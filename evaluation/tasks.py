"""Predeclared actions. These are labels, never browser input or expected output."""
from pathlib import Path
import json
from browser import APP, ROOT

def filt(col,value,op='equals'):
    return dict(operation='filter', column=col, operator=op, value=value)

def sort(column,down=True):
    return dict(operation='sort', columns=[column], descending=down)

def dedup(column):
    return dict(operation='drop_duplicates', columns=[column])

def calc(column,expression):
    return dict(operation='calculate', column=column, expression=expression)

def pivot(row,code,value,fn='sum',**kw):
    return dict(operation='pivot', columns=[row], names_from=code, values_from=value, function=fn, **kw)

def lookup(column,result,**kw):
    return dict(operation='lookup', column=column, source='SKU', key='SKU', right='input',
                result=result, start_row=2, end_row=8, **kw)

shortage=calc('Shortage','col("Target") - col("OnHand")')
total=calc('Total','col("Units") * col("Price")')
opened=filt('Status','Open')
ge='greater_than_or_equal'
tasks=[
    ('advanced',[opened]), ('stock',[filt('Target',5,ge)]), ('tiers',[filt('Month','Feb')]),
    ('advanced',[sort('Sales')]), ('stock',[sort('SKU')]),
    # The executor uses stable sorts, least significant key first.
    ('advanced',[sort('Sales'),sort('SKU',False)]),
    ('advanced',[dedup('Order')]), ('advanced',[dedup('SKU')]),
    ('advanced',[dedup('Order'),filt('Sales',85,ge)]),
    ('stock',[shortage]), ('formula',[total]), ('tiers',[calc('Double','col("Spend") * 2')]),
    ('formula',[total,sort('Total')]),
    ('stock',[dict(operation='fill_missing',column='OnHand',value=0)]),
    ('stock',[dict(operation='fill_missing',column='Depot',value='Unknown')]),
    ('advanced',[lookup('FirstOrder','Order')]),
    ('advanced',[lookup('FirstSale','Sales',syntax='legacy')]),
    ('advanced',[pivot('SKU','Quarter','Sales')]),
    ('advanced',[pivot('SKU','Quarter','Order','count')]),
    ('stock',[shortage,filt('Shortage',0,'greater_than')])
]

def kit(dest):
    dest.mkdir()
    guide=(ROOT/'REAL_RECORDINGS.md').read_text()
    (dest/'REAL_RECORDINGS.md').write_text(guide)
    for i,(name,steps) in enumerate(tasks,1):
        folder=dest/f'{i:02}'
        folder.mkdir()
        data=(APP/'examples/datasets'/f'{name}.csv').read_text()
        if i==14:
            data=data.replace('B,5,5','B,,5').replace('E,2,2','E,,2')
        if i==15:
            data=data.replace(',East\n',',\n')
        (folder/'input.csv').write_text(data)
        task=guide.split(f'|{i:02}|')[1].split('|')[0]
        (folder/'planned.json').write_text(json.dumps(dict(task=task,steps=steps),indent=2)+'\n')

def group(key,col):
    return dict(operation='group_by',columns=[key],aggregations=[
        dict(column=col,function='sum',alias='sum_'+col)])

formulas=[total,calc('Net','col("Total") * (1 - (10 / 100))'),
          dict(operation='conditional',column='Large',source='Total',operator='greater_than',value=20,then=1,**{'else':0}),
          calc('Margin','col("Net") - col("Units") * 3')]
samples={
 'sales':[dedup('transaction_id'),filt('status','Cancelled','not_equals'),group('region','revenue')],
 'formula':[opened,total,group('Region','Total'),sort('sum_Total')],
 'excel':[*formulas,sort('Total')],
 'complex':[total,opened,*formulas[1:],sort('Total'),sort('Region',False)],
 'excel-filter':[total,opened],
 'stock':[shortage,filt('Shortage',0,'greater_than')],
 'advanced':[dict(operation='lookup',column='Region',source='SKU',right='Rates',key='SKU',result='Region',start_row=1,end_row=1048576),
             dedup('Order'),opened,pivot('Region','Quarter','Sales')],
 'tiers':[dict(operation='lookup',column='Band',source='Spend',right='Rates',key='Minimum',result='Band',start_row=2,end_row=4,
               match='floor',search='last',syntax='legacy'),calc('Adjusted','col("Spend") * 2'),opened,
          pivot('Band','Month','Adjusted',show_as='percent_row')],
 'freight':[dict(operation='lookup',column='Rate',source='Depot',right='Fees',key='City',result='Fee',start_row=1,end_row=1048576,
                 extra_sources=['Service'],extra_keys=['Speed']),calc('Cost','excel_round(col("Pallets") * col("Rate"), 2)'),
            filt('Pallets',8,ge),pivot('Lane','Service','Cost')]
}

if __name__=='__main__':
    import sys
    kit(Path(sys.argv[1]))
