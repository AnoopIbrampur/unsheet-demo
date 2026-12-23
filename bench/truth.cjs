const fs=require('fs');
module.exports=(task,root)=>{
 const id=task.id;
 const read=(name,folder='datasets')=>fs.readFileSync(root+'/examples/'+folder+'/'+name+'.csv','utf8');
 const source={sales:'recording',excel:'formula',complex:'formula','excel-filter':'formula'}[id]||id;
 task.csv={input:id==='freight'?'Depot,Service,Pallets,Lane\nHarbor,Rush,7,South\nHarbor,Ground,8,North\nMetro,Rush,9,North\nMetro,Rush,12,North':read(source)};
 if(id==='advanced'||id==='tiers')task.csv.Rates=read(id==='advanced'?'territories':'thresholds');
 if(id==='freight')task.csv.Fees='City,Speed,Fee\nHarbor,Rush,12\nHarbor,Ground,8\nMetro,Rush,4';
 task.expectedCSV=id==='freight'?'Lane,Ground,Rush\nNorth,64,84':id==='excel-filter'?'Region,Units,Price,Status,Total\nWest,1,10,Open,10\nNorth,3,10,Open,30\nWest,3,10,Open,30':read(id==='sales'?'recording':id,'expected_outputs');
 const calc=(name,expr)=>'Calculated column|New column: '+name+'|Formula: ='+expr;
 const total=calc('Total','B2*C2'), filter='Filter rows|Column: Status|Operator: Equals|Value: Open';
 const formulas=[calc('Net','E2*(1-10%)'),calc('Large','IF(E2>20,1,0)'),calc('Margin','F2-B2*3')];
 const sections={
 sales:[null,'Remove duplicate transactions|Keep the first row for each transaction ID','Exclude cancelled orders|Filter the status column',null,'Total revenue by region|Group the remaining transactions by region',null,null],
 formula:[filter.replace('Equals','equals'),total,'Group by|Group by: Region|Column: Total|Function: Sum','Sort range|Column: sum_Total|Order: Descending'],
 excel:[null,total,...formulas,'Sort range|Column: Total|Order: largest to smallest'],
 complex:[total,filter,null,total,...formulas,'Sort levels|Column 1: Region|Order 1: a to z|Column 2: Total|Order 2: largest to smallest'],
 'excel-filter':[total,filter],
 advanced:[calc('Region','XLOOKUP(B2,Rates!A:A,Rates!B:B)'),'Macro|Sub CleanOrders()|Range("A1").CurrentRegion.RemoveDuplicates Columns:=1, Header:=xlYes|Range("A1").CurrentRegion.AutoFilter Field:=4, Criteria1:="Open"|End Sub','Review PivotTable|Rows: Region','Review PivotTable|Rows: Region|Columns: Quarter','PivotTable|Rows: Region|Columns: Quarter|Values: Sum of Sales'],
 tiers:[calc('Band','VLOOKUP(C2,Rates!$A$2:$B$4,2,TRUE)'),'Macro|Sub Report()|Range("F1").Value = "Adjusted"|Range("F2:F8").Formula = "=C2*2"|Dim data As Range|Set data = Range("A1").CurrentRegion|With data|.AutoFilter Field:=4, Criteria1:="Open"|End With|End Sub','PivotTable|Rows: Band|Columns: Month|Values: Sum of Adjusted|Show Values As: % of Row Total'],
 stock:['Macro fragment|Sub Restock()|Dim r As Long|Range("E1").Value = "Shortage"|For r = 2 To 7|Cells(r, 5).Value = Cells(r, 3).Value - Cells(r, 2).Value|Next r','Macro fragment|For r = 2 To 7|Cells(r, 5).Value = Cells(r, 3).Value - Cells(r, 2).Value|Next r|Dim stock As Range|Set stock = Range("A1").CurrentRegion|With stock','Macro fragment|Set stock = Range("A1").CurrentRegion|With stock|.AutoFilter Field:=5, Criteria1:=">0"|End With|End Sub'],
 freight:[calc('Rate','XLOOKUP(1,(Fees!A:A=A2)*(Fees!B:B=B2),Fees!C:C)'),calc('Cost','ROUND(C2*E2,2)'),'Macro|Sub Dispatch()|Range("A1").CurrentRegion.AutoFilter Field:=3, Criteria1:=">=8"|End Sub','PivotTable|Rows: Lane|Columns: Service|Values: Sum of Cost']
 };
 task.labels=sections[id];
 return task
}
