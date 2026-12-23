module.exports=function adapt({raw,w,h},fixed){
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
 return lines
}
