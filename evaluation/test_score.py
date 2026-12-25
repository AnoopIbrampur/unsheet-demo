import copy
import tempfile
import unittest
from pathlib import Path
from cohort import IDS, partition, write
from tasks import kit, tasks, total, opened
from score import assist, correct, engine, equal, normalize, score, table

class Scoring(unittest.TestCase):
    def setUp(self):
        self.expected=dict(columns=['Total'],rows=[[30]])
        self.steps=[opened,total]
        self.output=dict(self.expected,count=1,csv='Total\n30\n')
        self.draft=dict(readings=[],steps=copy.deepcopy(self.steps))
        self.raw=dict(runnable=True,displayed=True,events=[
            dict(kind='reader.worker.js',data=m) for m in [self.draft,self.output]])

    def result(self):
        return score('unit',self.raw,self.expected,self.steps)

    def test_same_output_missed_step(self):
        self.draft['steps'].pop(0)
        self.assertTrue(self.result()['output'])
        self.assertFalse(self.result()['steps'])

    def test_order_and_parameters(self):
        self.assertNotEqual(normalize(self.steps),normalize(self.steps[::-1]))
        self.draft['steps'][0]['value']='Closed'
        self.assertFalse(self.result()['steps'])

    def test_formula_structure(self):
        self.draft['steps'][1]['expression']="col('Units')*col('Price')"
        self.assertTrue(self.result()['steps'])
        self.draft['steps'][1]['expression']="col('Units')+col('Price')"
        self.assertFalse(self.result()['steps'])

    def test_wrong_output_with_and_without_warning(self):
        self.output['rows']=[[31]]
        self.assertTrue(self.result()['silent_wrong'])
        self.assertTrue(self.result()['steps'])
        self.raw['warning']='Unclear formula'
        self.assertTrue(self.result()['warned_wrong'])
        self.assertFalse(self.result()['silent_wrong'])

    def test_refusal_vs_failure(self):
        self.raw=dict(runnable=False,events=[])
        self.assertTrue(self.result()['refused'])
        self.raw['error']='Browser timeout'
        self.assertFalse(self.result()['refused'])
        self.assertFalse(self.result()['output'])

    def test_exact_rows_headers_and_types(self):
        self.assertFalse(equal(True,1))
        self.assertFalse(equal('1',1))
        self.assertTrue(equal(1,1.0))
        self.assertFalse(equal([[1],[2]],[[2],[1]]))
        self.assertFalse(equal(['A','B'],['B','A']))

    def test_normalization_and_execution_of_all_plans(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest=Path(tmp)/'kit'
            kit(dest)
            self.assertEqual(len(tasks),20)
            for key,(_,steps) in zip(IDS,tasks):
                data=table(dest/key/'input.csv')
                normalize(steps)
                # Check compatibility only. Never write the resulting tables.
                engine.execute(dict(name='unit',inputs=[dict(id='input',required_columns=data['columns'])],
                                    steps=steps),dict(input=data))
                self.assertFalse((dest/key/'expected.xlsx').exists())

    def test_edit_once_no_mutation(self):
        readings=[dict(time=1,heading='Filter rows',subtitle='',controls='Column: Status\nOperator: equals\nValue: Closed')]
        edit=dict(frame=1,field='controls',text=readings[0]['controls'].replace('Closed','Open'))
        with tempfile.TemporaryDirectory() as tmp:
            dest=Path(tmp)/'kit'
            kit(dest)
            result=assist(dest/'01',dict(readings=readings),[edit])
            self.assertEqual(result['edits'],1)
            self.assertEqual(len(result['output']['rows']),6)
        self.assertIn('Closed',readings[0]['controls'])
        for changes in [[edit,edit],[dict(edit,field='time')],[dict(edit,frame=0)]]:
            with self.assertRaises(ValueError):
                correct(readings,changes)

    def test_disjoint_seeded_split_on_unrelated_labels(self):
        keys=[f'test-{n}' for n in range(20)]
        split=partition(keys)
        self.assertEqual(partition(reversed(keys)),split)
        self.assertEqual([len(split['dev']),len(split['final'])],[8,12])
        self.assertEqual(set(split['dev']+split['final']),set(keys))

    def test_exclusive_lock(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'marker.json'
            write(path,{})
            with self.assertRaises(FileExistsError):
                write(path,{})

if __name__=='__main__':
    unittest.main()
