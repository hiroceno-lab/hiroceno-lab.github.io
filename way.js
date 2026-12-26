// 画廊（トップと /oils/）と、絵の説明ページ（/works/<id>/）の行き来。3種類のページの <head> で読む。
// 決まり：開いたら必ず島から始める。絵の説明ページから戻って来た時だけ、入って来た絵の所へ戻す。
// もう1つ：絵は、見えている絵の中に触れた時だけ開く（iPhone などは、リンクの少し外を触っても開くため）。
(function(){
  var D=document, KEY='gallery-way', WORK=/^\/works\/([\w-]+)\/(?:index\.html)?$/;
  var mem=null; // 保存できない環境では、ページが覚えている間だけ使う
  function get(){try{return JSON.parse(sessionStorage.getItem(KEY))}catch(e){return mem}}
  function put(v){mem=v;try{if(v)sessionStorage.setItem(KEY,JSON.stringify(v));else sessionStorage.removeItem(KEY)}catch(e){}}
  function ref(){var r=D.referrer.split(/[?#]/)[0];return r.indexOf(location.origin+'/')===0?r.slice(location.origin.length):''}
  function other(e){return e.defaultPrevented||e.button>0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey} // 別のタブで開く操作など
  var here=location.pathname, work=WORK.exec(here);

  /* ---- 絵の説明ページ：どの絵を見ていたかを残す。「画廊へ戻る」は、来た画廊へ帰る ---- */
  if(work){
    addEventListener('pageshow',function(){var v=get();if(!v||v.id!==work[1])put({id:work[1]})});
    D.addEventListener('DOMContentLoaded',function(){if(ref()==='/oils/')[].forEach.call(D.querySelectorAll('a[data-back]'),function(a){a.setAttribute('href','oils/')})});
    D.addEventListener('click',function(e){
      var a=e.target.closest&&e.target.closest('a[data-back]'), v=get();
      if(a&&!other(e)&&v&&v.at&&v.at===ref()&&history.length>1){e.preventDefault();history.back();} // 同じタブで絵から入って来た時は、そのまま一つ前へ
    });
    return;
  }

  /* ---- 画廊 ---- */
  var Way=window.Way={returned:false,fresh:false,place:function(){}}, from=null, dark=null;
  function kind(){var n=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0], o=performance.navigation;return n&&n.type||(o?['navigate','reload','back_forward'][o.type]:'')}
  function block(id){var a=D.querySelector('.works a[href$="works/'+id+'/"]');return a&&a.closest('.work')}
  function jump(y){try{scrollTo({left:0,top:y,behavior:'instant'})}catch(e){} if(Math.abs(scrollY-y)>1) scrollTo(0,y)} // 2つ目は、書き方の古いブラウザ用
  // 絵を画面に出す。文字の読み込みなどでずれる間だけ直し、さわられたら手を放す
  function show(w,loose){
    var end=Date.now()+1500, last=-1, go=true;
    ['touchstart','mousedown','wheel','keydown'].forEach(function(n){addEventListener(n,function(){go=false},{capture:true,passive:true,once:true})});
    (function f(){
      var b=go&&block(w.id); if(!b) return;
      var r=b.getBoundingClientRect(), y=w.top!=null?w.top:Math.max(16,(innerHeight-r.height)/2), s=scrollY;
      if(loose?r.bottom<60||r.top>innerHeight-60:Math.abs(r.top-y)>1){
        if(last>=0&&s>1&&Math.abs(s-last)>1) return; // ほかの操作で動いた
        jump(s+r.top-y);
      }
      last=scrollY; if(Date.now()<end) requestAnimationFrame(f);
    })();
  }
  function lights(){if(dark){dark.remove();dark=null}}

  Way.fresh=kind()==='navigate'; // 新しく開いた時は、ブラウザが前の位置を出すことは無い
  if(kind()==='back_forward') from=get();
  else if(kind()!=='reload'&&(work=WORK.exec(ref()))){from=get();if(!from||from.id!==work[1])from={id:work[1]}}
  put(null);
  if(from){
    if(from.at!==here) from={id:from.id};
    Way.returned=true;
    dark=D.createElement('style');dark.textContent='.island,.enter{visibility:hidden}';D.head.appendChild(dark); // 絵の所へ移るまで、島を見せない
    Way.place=function(){Way.place=function(){};show(from);lights()}; // 絵を並べ終えたら、すぐ呼ぶ
    D.addEventListener('DOMContentLoaded',function(){Way.place();lights()});
  }
  addEventListener('pageshow',function(e){ // ブラウザが前のページをそのまま出してきた時
    if(!e.persisted) return;
    var w=get(); put(null); Way.returned=!!w;
    if(w) show(w.at===here?w:{id:w.id},true);
  });

  var tap=null;
  addEventListener('touchstart',function(e){var t=e.changedTouches[0];tap={x:t.clientX,y:t.clientY,at:Date.now()}},{capture:true,passive:true});
  D.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('.works a[href]'); if(!a) return;
    var i=a.querySelector('img'), r=i&&i.getBoundingClientRect(), id=/works\/([\w-]+)\/$/.exec(a.getAttribute('href')), b=a.closest('.work');
    if(r&&tap&&Date.now()-tap.at<1500&&(tap.x<r.left||tap.x>r.right||tap.y<r.top||tap.y>r.bottom)){e.preventDefault();return}
    if(!id||!b||other(e)) return;
    put({id:id[1],at:here,top:b.getBoundingClientRect().top});
    if('scrollRestoration' in history) history.scrollRestoration='auto'; // 戻って来た時、ブラウザにも同じ位置を出してもらう
  },true);
})();
