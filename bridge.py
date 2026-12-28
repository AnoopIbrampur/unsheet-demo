import json
from contextlib import nullcontext
from unittest.mock import patch
from unsheet import local_vision, mac_vision, engine, intake, grid_review

terminal_frames = []
pending = None
workflow = None


def checked(payload):
    global workflow
    result = json.loads(payload)
    if not workflow:
        return payload
    candidate, workflow = workflow, None
    if grid_review.verified(tables['input'], terminal_frames, result['steps']):
        workflow = candidate
        return payload
    result.update(steps=[], observations=[], gaps=[])
    result['warnings'].append("Final worksheet not verified. Show the complete result clearly at the end of the clip.")
    return json.dumps(result)


class NeedOCR(BaseException):
    pass


def present(result):
    global workflow
    workflow = None if result.get('partial') else result['workflow']
    # Only committed actions get a preview row count. Duplicate and partial
    # observations remain visible without consuming an extra workflow step.
    if workflow:
        offset = 0
        columns = tables['input']['columns'].copy()
        for observation in result['observations']:
            if 'rows_after' not in observation:
                continue
            count = len(observation.get('translated_operations', [])) or 1
            if local_vision._slug(observation['observed_action']) == 'sort levels':
                reading = next(r for r in result['readings'] if r['time'] == observation['timestamp_end'])
                count = len(local_vision._actions(local_vision._extract_text(reading), columns, None, tables))
            observation['step_count'] = count
            columns = local_vision._advance(columns, workflow['steps'][offset:offset + count])
            offset += count
    return json.dumps({'steps': workflow['steps'] if workflow else [],
                       'warnings': result.get('ambiguities', []),
                       'observations': result['observations'],
                       'readings': result['readings'],
                       'gaps': [] if result.get('partial') else result.get('gap_times', [])})


def confirmed_lookup(readings, choices):
    # A missing name box may leave a complete formula marked for review.
    # Require the same formula and one unambiguous, fully verified lookup.
    if len(choices)!=1:
        return False
    steps,detail=choices[0]
    if len(steps)!=1 or steps[0]['operation']!='lookup':
        return False
    checks=[r['controls'].removeprefix('Formula: ').strip() for r in readings
            if r['heading']=='Check formula bar']
    return bool(checks) and all(c.startswith('=') and detail.startswith(c+' ·') for c in checks)


def grid_draft(readings, choice):
    global workflow
    steps, detail = choice
    workflow = grid_review.flow(tables['input']['columns'], steps)
    last = readings[-1]
    last.update(heading='Verified worksheet changes', subtitle=detail)
    output = grid_review.simulate(tables['input'], steps)
    obs = dict(timestamp_end=last['time'], evidence=detail, rows_after=len(output['rows']),
               step_count=len(steps), proposed_operation=steps[-1]['operation'])
    warnings=['Review the inferred rules before reuse. Other conditions may fit these rows.']
    if steps[-1]['operation']=='drop_duplicates':
        warnings.append('A later sort that left the rows in the same order cannot be verified. Check the desired order before reuse.')
    return checked(json.dumps(dict(steps=steps, readings=readings, observations=[obs],
        warnings=warnings, gaps=[])))


def handle(payload):
    global tables, workflow, terminal_frames, pending
    item = json.loads(payload)
    if 'choice' in item:
        index = item['choice']
        if not pending or type(index) is not int or not 0 <= index < len(pending[1]):
            raise ValueError('Choose a current workflow option.')
        readings, options = pending
        pending = None
        return grid_draft(readings, options[index])
    pending = None
    if 'file' in item:
        with open('/sheet', 'rb') as sheet:
            table = intake.parse(sheet.read(), item['file'])
        if not item.get('run'):
            terminal_frames = []
            tables = {'input': table}
            workflow = None
            return json.dumps({'rows': len(table['rows']), 'columns': table['columns']})
    if item.get('run'):
        if not workflow:
            raise ValueError('No verified workflow')
        source = tables
        if 'file' in item:
            missing = [c for c in tables['input']['columns'] if c not in table['columns']]
            if missing:
                raise ValueError("Columns don't match. Missing " + ', '.join(missing))
            source = {'input': table}
        result = engine.execute(workflow, source)
        output = result['output']
        with open('/export', 'wb') as csv:
            csv.write(intake.csv_bytes(output))
        return json.dumps({'columns': output['columns'], 'rows': output['rows'][:100],
                           'count': len(output['rows']), 'warnings': result.get('warnings', [])})
    workflow = None
    meta = {'duration': item['duration']}
    if 'edits' in item:
        return checked(present(local_vision.propose(meta, tables, item['edits'])))

    frames = item['frames']
    if not item.get('prior'):
        terminal_frames = []
        if frames and 0 <= item['duration']-frames[-1]['time'] <= .25:
            terminal_frames = [item['cache'][str(i)] for i in range(len(frames))]
    ids = {f['image']: i for i, f in enumerate(frames)}
    def read(image, *, enlarge=False):
        key = str(ids[image]) + ('z' if enlarge else '')
        if key not in item['cache']:
            raise NeedOCR(key)
        return item['cache'][key]

    try:
        with patch.object(mac_vision, 'reader', return_value=nullcontext(read)):
            result = local_vision.review(meta, tables, frames, mac_vision.MODEL)
    except NeedOCR as missing:
        return json.dumps({'miss': missing.args[0]})
    if item.get('prior') and not result.get('partial'):
        merged = sorted(item['prior'] + result['readings'], key=lambda r:r['time'])
        result = local_vision.propose(meta, tables, merged)
    readings = result['readings']
    explicit = (result.get('workflow') or {}).get('steps')
    check_bar = any(r['heading']=='Check formula bar' for r in readings)
    safe = all(r['heading'] in ('', 'Review PivotTable', 'Calculated column', 'Check formula bar') for r in readings)
    if terminal_frames and readings and safe and not item.get('prior') and not result.get('partial'):
        choices = grid_review.alternatives(tables['input'],terminal_frames,explicit)
        if check_bar and not confirmed_lookup(readings,choices):
            return checked(present(result))
        if not choices and not explicit and all(r['heading'] in ('','Review PivotTable') for r in readings):
            pivot = grid_review.pivot(tables['input'],terminal_frames[-1])
            if pivot:
                choices = [pivot]
        if len(choices)>1:
            pending = readings, choices
            return json.dumps(dict(steps=[],readings=readings,observations=[],gaps=[],
                choices=[steps for steps,_ in choices],
                warnings=['Multiple rules produce the same table. Choose the intended rule before running.']))
        if choices:
            return grid_draft(readings,choices[0])
    return checked(present(result))
