import json
from contextlib import nullcontext
from unittest.mock import patch
from unsheet import local_vision, mac_vision, engine, intake, grid_review

terminal_frames = []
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


def handle(payload):
    global tables, workflow, terminal_frames
    item = json.loads(payload)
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
    # Only fall back for otherwise unreadable sheets or incomplete pivot panes.
    readings = result['readings']
    if (not result.get('workflow') and not item.get('prior') and readings
            and all(r['heading'] in ('', 'Review PivotTable') for r in readings)):
        boxes = [item['cache'][str(i)] for i in range(len(frames))]
        proposal = grid_review.infer(tables['input'], boxes)
        if proposal:
            steps, detail = proposal
            workflow = grid_review.flow(tables['input']['columns'], steps)
            last = readings[-1]
            last.update(heading='Inferred from worksheet changes', subtitle=detail)
            warning = (f"{last['time']:.1f}s · Review inferred steps before reuse. "
                       "Other keys or conditions may produce the same rows. "
                       "Editing rebuilds from explicit controls only.")
            output = grid_review.simulate(tables['input'], steps)
            observation = dict(timestamp_end=last['time'], evidence=detail,
                               rows_after=len(output['rows']), step_count=len(steps),
                               proposed_operation=steps[-1]['operation'])
            return checked(json.dumps(dict(steps=steps, readings=readings, observations=[observation],
                                   warnings=[warning], gaps=[])))
    return checked(present(result))
