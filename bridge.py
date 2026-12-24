import json
from contextlib import nullcontext
from unittest.mock import patch
from unsheet import local_vision, mac_vision, engine, intake

class NeedOCR(BaseException):
    pass


def handle(payload):
    global tables, workflow
    item = json.loads(payload)
    if item.get('run'):
        return json.dumps(engine.execute(workflow, tables)['output'])
    if 'csv' in item:
        tables = {'input': intake.parse(item['csv'].encode(), 'input.csv')}
        workflow = None
        return 'true'

    frames = item['frames']
    ids = {f['image']: i for i, f in enumerate(frames)}
    def read(image, *, enlarge=False):
        key = str(ids[image]) + ('z' if enlarge else '')
        if key not in item['cache']:
            raise NeedOCR(key)
        return item['cache'][key]

    meta = {'duration': item['duration']}
    try:
        with patch.object(mac_vision, 'reader', return_value=nullcontext(read)):
            result = local_vision.review(meta, tables, frames, mac_vision.MODEL)
    except NeedOCR as missing:
        return json.dumps({'miss': missing.args[0]})
    if item.get('prior') and not result.get('partial'):
        merged = sorted(item['prior'] + result['readings'], key=lambda r:r['time'])
        result = local_vision.propose(meta, tables, merged)
    workflow = None if result.get('partial') else result['workflow']
    return json.dumps({'steps': workflow['steps'] if workflow else [],
                       'warnings': result.get('ambiguities', []),
                       'readings': result['readings'],
                       'gaps': [] if result.get('partial') else result.get('gap_times', [])})
