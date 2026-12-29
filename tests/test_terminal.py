import json,unittest
import bridge
from unittest.mock import patch
from unsheet import grid_review as grid
def sheet(rows):
    return [dict(x=.05+i*.1,y=.2+j*.04,h=.02,w=.04,text=v,confidence=.95)
            for j,row in enumerate([['A','B','C'],['City','Cost'],*rows])
            for i,v in enumerate(row)]
class TestGate(unittest.TestCase):
    def test_lookup_needs_exact_formula(self):
        r=[dict(heading='Check formula bar',controls='Formula: =XLOOKUP(A2,B:B,C:C)')]
        match=([dict(operation='lookup')],'=XLOOKUP(A2,B:B,C:C) · verified')
        self.assertTrue(bridge.confirmed_formula(r,[match]))
        self.assertFalse(bridge.confirmed_formula(r,[match,match]))
        r[0]['controls']='Formula: =XLOOKUP(A2,B:B,D:D)'
        self.assertFalse(bridge.confirmed_formula(r,[match]))

    def test_arithmetic_needs_the_formula_on_screen(self):
        read=lambda *formulas:[dict(heading='Check formula bar',controls='Formula: '+f) for f in formulas]
        calc,sort=dict(operation='calculate'),dict(operation='sort')
        choice=([calc,sort],'=B2-C2 · intermediate view confirmed · 31 visible rows matched')
        self.assertTrue(bridge.confirmed_formula(read('=B2-C2','=B2-C2'),[choice]))
        self.assertFalse(bridge.confirmed_formula(read('=B2-C2','=B2-D2'),[choice]))
        self.assertFalse(bridge.confirmed_formula(read('=B2-C'),[choice]))
        self.assertFalse(bridge.confirmed_formula(read('=B2-C2'),[([sort],'Row order · 31 visible rows matched')]))
        self.assertFalse(bridge.confirmed_formula(read('=B2-C2'),[([calc,calc],choice[1])]))
        self.assertFalse(bridge.confirmed_formula(read('=B2-C2'),[choice,choice]))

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
    def test_title_read_two_ways(self):
        def frame(title):
            boxes=[dict(x=.05+i*.1,y=.2+j*.04,h=.02,w=.04,text=v,confidence=.95)
                   for j,row in enumerate([['A','B','C','D'],['City','Cost','Tax',title],['A','7','1','6'],['B','3','2','1']]) for i,v in enumerate(row)]
            return [b for b in boxes if b['text']]
        bridge.tables={'input':dict(columns=['City','Cost','Tax'],rows=[['A',7,1],['B',3,2]])}
        calc=[dict(operation='calculate',column='Initiat')]
        bridge.terminal_frames=[frame(''),frame('Initial'),frame('Initiat'),frame('Initiat')]
        note,=bridge.unclear_title(calc)
        self.assertIn('Initiat and Initial',note)
        self.assertEqual(bridge.unclear_title([dict(operation='sort')]),[])
        bridge.terminal_frames=[frame(''),frame('Init'),frame('Initial'),frame('Initial')]
        self.assertEqual(bridge.unclear_title(calc),[])

    def test_sort_that_the_recording_cannot_show(self):
        dedupe=[dict(operation='drop_duplicates',columns=['Team'])]
        rows=[['A',39,5,'Red'],['B',20,9,'Red'],['C',29,2,'Blue'],['D',11,7,'Green']]
        bridge.tables={'input':dict(columns=['ID','Shifts','Hours','Team'],rows=rows)}
        note,=bridge.hidden_sort(dedupe)
        self.assertIn('by ID or Shifts.',note)
        self.assertEqual(bridge.hidden_sort(dedupe+[dict(operation='sort',columns=['Shifts'],descending=True)]),[])
        bridge.tables['input']['rows']=[['B',20,5,'Red'],['A',39,9,'Blue'],['C',11,7,'Green']]
        bridge.tables['input']['rows'][2][2]=6
        self.assertEqual(bridge.hidden_sort(dedupe),[])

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

    def test_choice_is_checked_and_single_use(self):
        bridge.terminal_frames=[self.a,self.b,self.b]
        bridge.pending=([{'time':2}],[(self.steps,'sorted')],0)
        bridge.workflow=None
        with self.assertRaises(ValueError):
            bridge.handle('{"choice":-1}')
        self.assertEqual(json.loads(bridge.handle('{"choice":0}'))['steps'],self.steps)
        with self.assertRaises(ValueError):
            bridge.handle('{"choice":0}')

    def cutoff(self):
        self.t=dict(columns=['City','Cost'],rows=[['A',97],['B',112],['C',300],['D',12]])
        bridge.tables={'input':self.t}
        before=sheet([['A','97'],['B','112'],['C','300'],['D','12']])
        after=sheet([['B','112'],['C','300']])
        bridge.terminal_frames=[before,after,after]
        steps=[dict(operation='filter',column='Cost',operator='greater_than_or_equal',value=112)]
        return json.loads(bridge.grid_draft([{'time':2}],(steps,'subset')))
    def test_unseen_cutoff_is_disclosed_and_confirmed(self):
        gap,=self.cutoff()['cutoffs']
        self.assertEqual((gap['hidden'],gap['kept']),(97,112))
        with self.assertRaisesRegex(ValueError,'recording'):
            bridge.handle('{"cutoff":{"step":0,"operator":"greater_than","value":200}}')
        self.assertEqual(bridge.workflow['steps'][0]['value'],112)
        out=json.loads(bridge.handle('{"cutoff":{"step":0,"operator":"greater_than_or_equal","value":100}}'))
        self.assertEqual((out['steps'][0]['value'],out['cutoffs']),(100,[]))
    def test_settled_formula_leaves_room_for_the_next_step(self):
        # The headers scrolled away after the formula was read, then a filter was applied.
        rows=[['A',5,2],['B',9,1],['C',3,7],['D',8,8]]
        self.t=dict(columns=['City','Cost','Tax'],rows=rows)
        bridge.tables={'input':self.t}
        def grid_of(names,rows):
            return [dict(x=.05+i*.1,y=.2+j*.04,h=.02,w=.04,text=str(v),confidence=.95)
                    for j,row in enumerate([['A','B','C','D'][:len(names)],names,*rows]) for i,v in enumerate(row)]
        full=['City','Cost','Tax','Total']
        after=[r+[r[1]+r[2]] for r in rows]
        kept=[r for r in after if r[3]>=10]
        frames=[grid_of(full[:3],rows),grid_of(full,after),grid_of(full,kept),grid_of(full,kept)]
        calc=dict(operation='calculate',column='Total',expression='col("Cost") + col("Tax")')
        def read(workflow):
            readings=[dict(time=t,heading=h,subtitle='',controls=c) for t,h,c in
                      [(0,'',''),(1,'Calculated column','=B2+C2'),(2,'Check formula bar','=B2+C2'),(3,'Check formula bar','=B2+C2')]]
            result=dict(readings=readings,observations=[],ambiguities=[],workflow=workflow)
            item=dict(duration=3,frames=[dict(time=t,image=str(t)) for t in range(4)],cache={str(i):f for i,f in enumerate(frames)})
            with patch.object(bridge.local_vision,'review',return_value=result):
                return json.loads(bridge.handle(json.dumps(item)))
        done=read(grid.flow(self.t['columns'],[calc]))
        self.assertEqual([s['operation'] for s in done['steps']],['calculate','filter'])
        # While any formula reading is unresolved there is no explicit workflow, and nothing can run.
        self.assertFalse(read(None)['steps'])

    def test_controls_already_read_are_not_questioned(self):
        self.cutoff()
        steps=bridge.workflow['steps']
        self.assertEqual(json.loads(bridge.grid_draft([{'time':2}],(steps,'read'),1))['cutoffs'],[])
    def test_cutoff_needs_a_verified_workflow(self):
        self.cutoff()
        bridge.workflow=None
        with self.assertRaisesRegex(ValueError,'No verified'):
            bridge.handle('{"cutoff":{"step":0,"operator":"greater_than","value":100}}')

    def test_choice_cannot_override_final_state(self):
        bridge.terminal_frames=[self.a,self.b,self.a]
        bridge.pending=([{'time':2}],[(self.steps,'sorted')],0)
        self.assertFalse(json.loads(bridge.handle('{"choice":0}'))['steps'])
        self.assertIsNone(bridge.workflow)

unittest.main()
