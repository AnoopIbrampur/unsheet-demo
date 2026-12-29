import json
from contextlib import nullcontext
from unittest.mock import patch
from unsheet import local_vision, mac_vision, engine, intake, grid_review, partial, reuse

terminal_frames = []
pending = None
workflow = None
cutoffs = []


def proven(steps):
    """Require the whole visible ending. A long worksheet also reports how much was visible."""
    if grid_review.verified(tables['input'], terminal_frames, steps):
        return {}
    return partial.evidence(tables['input'], terminal_frames, steps)


def checked(payload, guessed=None):
    """guessed is the first step inferred from row changes, not read from a control."""
    global workflow, cutoffs
    cutoffs = []
    result = json.loads(payload)
    if not workflow:
        return payload
    candidate, workflow = workflow, None
    coverage = proven(result['steps'])
    if coverage is not None:
        workflow = candidate
        if coverage:
            result['coverage'] = coverage
            unclear = f" The text on {coverage['unclear']} of them was unclear." if coverage['unclear'] else ''
            result['warnings'].append(f"{coverage['seen']} of {coverage['total']} result rows were on screen and fit these steps."
                                      f"{unclear} Check the rest of the output before relying on it.")
        if guessed is not None:
            cutoffs = (partial.gaps(tables['input'], terminal_frames, workflow['steps'], guessed) if coverage
                       else reuse.gaps(workflow, tables, guessed))
            result['cutoffs'] = described(cutoffs)
        return json.dumps(result)
    result.update(steps=[], observations=[], gaps=[])
    result['warnings'].append("Final worksheet not verified. Show the complete result clearly at the end of the clip.")
    return json.dumps(result)


def described(gaps):
    return [dict(g, suggestions=reuse.suggestions(g)) for g in gaps]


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


def confirmed_formula(readings, choices):
    # A missing name box or an unclear header may leave a complete formula marked
    # for review. Require the same formula and one fully verified explanation.
    if len(choices)!=1:
        return False
    steps,detail=choices[0]
    formulas=[s['operation'] in ('lookup','calculate') for s in steps]
    if not steps or not formulas[0] or sum(formulas)!=1:
        return False
    checks=[r['controls'].removeprefix('Formula: ').strip() for r in readings
            if r['heading']=='Check formula bar']
    return bool(checks) and all(c.startswith('=') and detail.startswith(c+' ·') for c in checks)


def unclear_title(steps):
    """The title of a new column has nothing in the starting file to check it against, so the frames have to agree."""
    if not any(s['operation'] in ('calculate','lookup') for s in steps):
        return []
    columns, seen = tables['input']['columns'], {}
    for frame in terminal_frames:
        found = grid_review.grid(frame, columns)
        name = found[0] if found else (partial.view(frame, columns) or {}).get('name')
        if name:
            seen[name] = seen.get(name, 0) + 1
    # A title that is still being typed is the start of the finished one.
    names = [n for n in seen if not any(o != n and o.startswith(n) for o in seen)]
    if len(names) < 2:
        return []
    names = sorted(names, key=lambda n: -seen[n])
    return [f"The new column's title was read as {' and '.join(names[:3])} in different frames. Check the title in the result."]


def hidden_sort(steps):
    """Removing duplicates can leave rows already in order, so a sort after it would change nothing on screen."""
    if not steps or steps[-1]['operation']!='drop_duplicates':
        return []
    output = grid_review.simulate(tables['input'], steps)
    names = [c for c in output['columns'] if any(
        (grid_review.simulate(output, [dict(operation='sort',columns=[c],descending=d)]) or {}).get('rows')==output['rows']
        for d in (False,True))] if output else []
    if not names:
        return []
    names = names[0] if len(names)==1 else ', '.join(names[:-1])+' or '+names[-1]
    return [f"After removing duplicates, the rows in the recording were already in order by {names}. "
            "If you also sorted them, the recording could not show it and these steps leave it out."]


def grid_draft(readings, choice, guessed=0):
    global workflow
    steps, detail = choice
    workflow = grid_review.flow(tables['input']['columns'], steps)
    last = readings[-1]
    last.update(heading='Verified worksheet changes', subtitle=detail)
    output = grid_review.simulate(tables['input'], steps)
    obs = dict(timestamp_end=last['time'], evidence=detail, rows_after=len(output['rows']),
               step_count=len(steps), proposed_operation=steps[-1]['operation'])
    warnings=['Review the inferred rules before reuse. Other conditions may fit these rows.']
    warnings += unclear_title(steps) + hidden_sort(steps)
    return checked(json.dumps(dict(steps=steps, readings=readings, observations=[obs],
        warnings=warnings, gaps=[])), guessed)


def handle(payload):
    global tables, workflow, terminal_frames, pending, cutoffs
    item = json.loads(payload)
    if 'cutoff' in item:
        if not workflow:
            raise ValueError('No verified workflow')
        answer = item['cutoff']
        candidate, left = reuse.settle(workflow, cutoffs, answer.get('step'), answer.get('operator'), answer.get('value'))
        # The answer must still explain every verified row of the recording.
        if proven(candidate['steps']) is None:
            raise ValueError("That cutoff doesn't match the recording.")
        workflow, cutoffs = candidate, left
        return json.dumps(dict(steps=workflow['steps'], cutoffs=described(cutoffs)))
    if 'choice' in item:
        index = item['choice']
        if not pending or type(index) is not int or not 0 <= index < len(pending[1]):
            raise ValueError('Choose a current workflow option.')
        readings, options, guessed = pending
        pending = None
        return grid_draft(readings, options[index], guessed)
    pending = None
    if 'file' in item:
        with open('/sheet', 'rb') as sheet:
            table = intake.parse(sheet.read(), item['file'])
        if not item.get('run'):
            terminal_frames = []
            tables = {'input': table}
            workflow = None
            cutoffs = []
            return json.dumps({'rows': len(table['rows']), 'columns': table['columns']})
    if item.get('run'):
        if not workflow:
            raise ValueError('No verified workflow')
        source, applied, notes = tables, workflow, []
        if 'file' in item:
            missing = [c for c in tables['input']['columns'] if c not in table['columns']]
            if missing:
                raise ValueError("Columns don't match. Missing " + ', '.join(missing))
            source = {'input': table}
            applied, notes = reuse.extend(workflow, tables)
        # Rows below the window can depend on the cutoff in the recorded file too.
        questions = reuse.undecided(applied, source, cutoffs)
        if questions:
            return json.dumps({'questions': questions})
        if 'file' in item:
            notes += [f"The recording never showed the exact {g['column']} cutoff. No row in this file depends on it."
                      for g in cutoffs]
            notes += unclear_title(workflow['steps']) + hidden_sort(workflow['steps'])
        result = engine.execute(reuse.excel(applied), source)
        output = result['output']
        with open('/export', 'wb') as csv:
            csv.write(intake.csv_bytes(output))
        return json.dumps({'columns': output['columns'], 'rows': output['rows'][:100],
                           'count': len(output['rows']), 'warnings': notes + result.get('warnings', [])})
    workflow = None
    cutoffs = []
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
    # An unresolved formula reading always blocks the explicit steps.
    check_bar = not explicit and any(r['heading']=='Check formula bar' for r in readings)
    safe = all(r['heading'] in ('', 'Review PivotTable', 'Calculated column', 'Check formula bar') for r in readings)
    if terminal_frames and readings and safe and not item.get('prior') and not result.get('partial'):
        choices = (grid_review.alternatives(tables['input'],terminal_frames,explicit)
                   or partial.alternatives(tables['input'],terminal_frames,explicit))
        if check_bar and not confirmed_formula(readings,choices):
            return checked(present(result))
        if not choices and not explicit and all(r['heading'] in ('','Review PivotTable') for r in readings):
            pivot = grid_review.pivot(tables['input'],terminal_frames[-1])
            if pivot:
                choices = [pivot]
        if len(choices)>1:
            pending = readings, choices, len(explicit or [])
            return json.dumps(dict(steps=[],readings=readings,observations=[],gaps=[],
                choices=[steps for steps,_ in choices],
                warnings=['Multiple rules produce the same table. Choose the intended rule before running.']))
        if choices:
            return grid_draft(readings,choices[0],len(explicit or []))
        hidden = partial.out_of_view(tables['input'],terminal_frames)
        if hidden and not explicit:
            declined = json.loads(checked(present(result)))
            if not declined['steps']:
                declined['hint'] = (f"The filter kept {hidden[0]} of {hidden[1]} rows, but the rows it hid were never on screen. "
                                    "Record it again and scroll down until the row numbers skip.")
            return json.dumps(declined)
    return checked(present(result))
