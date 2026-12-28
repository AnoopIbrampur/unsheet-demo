import json,unittest
import bridge
from unsheet import grid_review as grid
def sheet(rows):
    return [dict(x=.05+i*.1,y=.2+j*.04,h=.02,w=.04,text=v,confidence=.95)
            for j,row in enumerate([['A','B','C'],['City','Cost'],*rows])
            for i,v in enumerate(row)]
class TestGate(unittest.TestCase):
    def setUp(self):
        self.t=dict(columns=['City','Cost'],rows=[['A',7],['B',3]])
        self.a=sheet([['A','7'],['B','3']])
        self.b=sheet([['B','3'],['A','7']])
        self.steps=[dict(operation='sort',columns=['Cost'])]
        bridge.tables={'input':self.t}
        bridge.workflow=grid.flow(self.t['columns'],self.steps)
    def check(self,frames):
        bridge.terminal_frames=frames
        return json.loads(bridge.checked(json.dumps(dict(steps=self.steps,warnings=[]))))
    def test_exec_disabled_on_conflict(self):
        self.assertFalse(self.check([self.a,self.b,self.b,self.a])['steps'])
        with self.assertRaisesRegex(ValueError,'No verified'): bridge.handle('{"run":true}')
    def test_verified(self):
        self.assertTrue(self.check([self.a,self.b,self.b])['steps'])
    def test_missing(self):
        self.assertFalse(self.check([self.a,self.b,[]])['steps'])
    def test_no_stale_execution(self):
        self.assertTrue(self.check([self.a,self.b,self.b])['steps'])
        out=json.loads(bridge.handle('{"duration":5,"edits":[{"time":0,"heading":"","controls":"","subtitle":""}]}'))
        self.assertFalse(out['steps']);self.assertIsNone(bridge.workflow)
unittest.main()
