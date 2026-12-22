// The accessory and every joining strand use this same moving anchor.
// The low band follows the sloping nape as it descends towards the neck.
export function tieOffset(kind,h){
  if(kind===5)return [26*h-13,25-14*h]
  return [22.5*h,14.8*h]
}
