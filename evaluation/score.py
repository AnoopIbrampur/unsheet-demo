"""Compare saved observations with independent truth, never with OCR-generated targets."""
import ast
import json
import sys
from pathlib import Path
from browser import ROOT
from tasks import samples

sys.path.insert(0,str(ROOT/'engine'))
from unsheet import engine, intake, local_vision


def load(path):
    return json.loads(path.read_text())


def canonical(value):
    # JSON distinguishes booleans from numbers. Header case and row order matter.
    if type(value) is float and value.is_integer():
        return int(value)
    if isinstance(value,list):
        return [canonical(v) for v in value]
    if isinstance(value,dict):
        return {k:canonical(v) for k,v in value.items()}
    return value


def equal(a,b):
    return json.dumps(canonical(a),sort_keys=True,allow_nan=False)==json.dumps(canonical(b),sort_keys=True,allow_nan=False)


def normalize(steps):
    if not steps:
        return []
    roles=['input']+sorted({s['right'] for s in steps if 'right' in s and s['right']!='input'})
    inputs=[{'id':name,'required_columns':['placeholder']} for name in roles]
    out=engine.validate_workflow({'name':'Score','steps':steps,'inputs':inputs})['steps']
    for step in out:
        op=step['operation']
        if op=='calculate':
            # Parse structure only. Never evaluate text or algebraically rewrite it.
            step['expression']=ast.dump(ast.parse(step['expression'].strip(),mode='eval'))
        if op=='sort':
            step.setdefault('descending',False)
        if op=='pivot':
            step.setdefault('function','sum')
        if op=='lookup':
            for k,v in dict(match='exact',search='first',start_row=2,end_row=1048576,syntax='exact').items():
                step.setdefault(k,v)
    return out


def table(path):
    return intake.parse(path.read_bytes(),path.name)


def unpack(raw):
    messages=[e['data'] for e in raw['events'] if e['kind'].endswith('reader.worker.js') and isinstance(e['data'],dict)]
    draft=next((m for m in reversed(messages) if 'readings' in m),{})
    execution=next((m for m in reversed(messages) if 'csv' in m),{})
    return draft,execution


def actual(execution):
    if not execution:
        return None
    if execution['count']!=len(execution['rows']):
        return intake.parse(execution['csv'].encode(),'output.csv')
    return {k:execution[k] for k in ('columns','rows')}


def correct(readings,patches):
    # A change is one distinct frame and editable field, regardless of keystrokes.
    if not isinstance(patches,list) or not patches:
        raise ValueError('No human corrections supplied')
    changed=[r.copy() for r in readings]
    seen=set()
    for patch in patches:
        index,field,text=patch['frame'],patch['field'],patch['text']
        if (type(index)!=int or not 1<=index<=len(readings) or field not in local_vision.TEXT_FIELDS
                or not isinstance(text,str) or (index,field) in seen or readings[index-1][field]==text):
            raise ValueError('Invalid, repeated or unchanged edit')
        changed[index-1][field]=text
        seen.add((index,field))
    return changed


def assist(folder,draft,patches):
    readings=correct(draft['readings'],patches)
    tables={'input':table(folder/'input.csv')}
    review=local_vision.propose({'duration':max(1,readings[-1]['time'])},tables,readings)
    flow=review['workflow']
    return dict(edits=len(patches),review=review,
                output=engine.execute(flow,tables)['output'] if flow else None)


def score(key,raw,expected,steps,assisted=None):
    draft,execution=unpack(raw)
    output=actual(execution) if raw.get('displayed') else None
    warned=bool(raw.get('warning') or raw.get('flags') or execution.get('warnings') or draft.get('warnings'))
    good=equal(output,expected)
    failed=raw.get('error') or (raw.get('runStatus') if raw.get('runnable') and output is None else None)
    refused=not raw.get('runnable') and not failed
    return dict(id=key,output=good,steps=bool(draft.get('steps')) and equal(normalize(draft['steps']),normalize(steps)),
                silent_wrong=output is not None and not good and not warned,
                warned_wrong=output is not None and not good and warned,
                refused=refused,error=failed or None,warning=raw.get('warning',''),
                assisted=equal(assisted['output'],expected) if assisted is not None else None,
                edits=assisted['edits'] if assisted is not None else None)


def summarize(rows):
    n=len(rows)
    lines=['| Case | Output | Steps | Fixed output | Edits | Silent wrong | Warned wrong | No draft | Error |',
           '|---|---|---|---|---|---|---|---|---|']
    fields=['output','steps','assisted','edits','silent_wrong','warned_wrong','refused','error']
    for row in rows:
        values=[str(row[k]) if k=='edits' and row[k] is not None else
                '—' if row[k] is None and k!='error' else 'yes' if row[k] else 'no' for k in fields]
        lines.append('| '+' | '.join([row['id'],*values])+' |')
    tested=sum(r['assisted'] is not None for r in rows)
    lines+=['',f'Denominator {n}. Human edits attempted on {tested} of {n}. A dash means unmeasured.','']
    for k in fields:
        if k=='edits':
            lines.append(f'- Total changed fields {sum(r[k] or 0 for r in rows) if tested else "unmeasured"}')
        elif k=='assisted' and not tested:
            lines.append('- Assisted accuracy unmeasured')
        else:
            lines.append(f'- {k} {sum(bool(r[k]) for r in rows)} of {n}')
    for r in rows:
        if r['error'] or r['warning']:
            lines+=['',f"**{r['id']}** {r['error'] or r['warning']}"]
    return '\n'.join(lines)+'\n'


def report(rows,dest):
    text=summarize(rows)
    if {r["id"] for r in rows}==set(samples):
        text=("# Development check · nine simulated clips\n\n"
              "These are existing examples, not the 20 real Excel recordings. Each used the shipped single-sheet upload interface. "
              "Advanced, tiers and freight require a second sheet unavailable in this interface. These remain in the denominator. "
              "No human corrections were attempted.\n\n"+text)
    (dest/'scores.json').write_text(json.dumps(rows,indent=2)+'\n')
    (dest/'report.md').write_text(text)
    print(text)


if __name__=='__main__':
    dest=Path(sys.argv[1])
    rows=[]
    for key,steps in samples.items():
        folder=dest/key
        path=folder/'raw.json'
        raw=load(path) if path.exists() else {'events':[],'error':'No browser record'}
        rows.append(score(key,raw,table(folder/'expected.csv'),steps))
    report(rows,dest)
