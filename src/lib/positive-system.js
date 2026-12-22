// In-place Cholesky solve. Only the lower triangle is read.
export function solveSPD(A,b,n){
 for(let r=0;r<n;r++){
  for(let j=0;j<=r;j++){
   let v=A[r*n+j]
   for(let k=0;k<j;k++)v-=A[r*n+k]*A[j*n+k]
   if(r===j)A[r*n+r]=Math.sqrt(Math.max(v,1e-10))
   else A[r*n+j]=v/A[j*n+j]
  }
 }
 const out=Float64Array.from(b)
 for(let r=0;r<n;r++){
  let d=out[r]
  for(let k=0;k<r;k++)d-=A[r*n+k]*out[k]
  out[r]=d/A[r*n+r]
 }
 for(let r=n-1;r>=0;r--){
  let d=out[r]
  for(let k=r+1;k<n;k++)d-=A[k*n+r]*out[k]
  out[r]=d/A[r*n+r]
 }
 return out
}
