module.exports=function adapt({raw,w,h},fixed,alternate=[]){
 const lines=[];
 for(const r of raw.lines?.flat()||raw){
 let a,b,c,d;
 if(r.poly){
 const x=r.poly.map(p=>p[0]),y=r.poly.map(p=>p[1]);
 a=Math.min(...x);b=Math.min(...y);c=Math.max(...x);d=Math.max(...y);
 }else if(r.bbox)({x0:a,x1:c,y0:b,y1:d}=r.bbox);
 else {a=r.box.x;b=r.box.y;c=a+r.box.width;d=b+r.box.height}
 lines.push({text:r.text.trim(),confidence:r.score??r.confidence,x:a/w,y:b/h,w:(c-a)/w,h:(d-b)/h});
 }
 if(fixed){
 const visible=lines.map(l=>l.text).join('\n');
 for(const line of lines){
 const clean=t=>t.replace(/\s/g,'');
 if(module.exports.ambiguous(line)){
 const candidate=clean(line.text).replace(/(Range\("[A-Z]+)[Il]("\))/,'$11$2');
 const confirmed=alternate.find(other=>Math.abs(line.y-other.y)<.015 &&
 Math.abs(line.x-other.x)<.03 && clean(other.text)===candidate);
 if(confirmed)Object.assign(line,confirmed);
 }
 if(/Cells\(/i.test(visible)){
 line.text=line.text.replace(/^(For|Next)([a-z])(?=\s*=|$)/i,(token,verb,v)=>
 new RegExp('Cells\\(\\s*'+v+'\\s*,','i').test(visible)?verb+' '+v:token);
 if(!line.text.includes('"')&&/Cells\(/i.test(line.text))line.text=line.text.replaceAll('−','-');
 }
 }
 }
 return lines
}
module.exports.ambiguous=line=>/Range\("[A-Z]+[Il]"\)/.test(line.text);
