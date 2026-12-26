/** Runs before the first paint, so the page never flashes in another colour. Unknown values simply match no style. */
export const LOOK_SCRIPT = `try{var l=JSON.parse(localStorage.getItem("property-manager-look")||"{}");for(var k in l)if(/^[a-z]+$/.test(k)&&/^[a-z]+$/.test(l[k]))document.documentElement.setAttribute("data-"+k,l[k])}catch(e){}`;
