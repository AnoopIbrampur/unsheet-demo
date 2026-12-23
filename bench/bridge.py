import json
from contextlib import nullcontext
from unittest.mock import patch
from unsheet import local_vision, mac_vision, engine, intake

class NeedOCR(BaseException):
    pass

def review(payload):
    item=json.loads(payload)
    frames=item["frames"]
    tables={k:intake.parse(v.encode(),k+'.csv') for k,v in item['csv'].items()} if "csv" in item else {"input":item["source"]}
    ids={f["image"]:i for i,f in enumerate(frames)}
    def read(image, *, enlarge=False):
        key=str(ids[image])+('z' if enlarge else '')
        if key not in item['cache']:
            raise NeedOCR(key)
        return item['cache'][key]
    try:
        with patch.object(mac_vision,"reader",return_value=nullcontext(read)):
            result=local_vision.review({"duration":item.get('duration',6)},tables,frames,mac_vision.MODEL)
    except NeedOCR as missing:
        return json.dumps(dict(miss=missing.args[0]))
    if item.get('prior'):
        merged=sorted(item['prior']+result['readings'],key=lambda r:r['time'])
        result=local_vision.propose({"duration":item['duration']},tables,merged)
    flow=result["workflow"]
    if flow:
        result["output"]=engine.execute(flow,tables)["output"]
    return json.dumps(result)
