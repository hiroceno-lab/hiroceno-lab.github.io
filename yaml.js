// YAML の見た目で行を組み立てる小さな関数群
(function(){
  var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]})};
  window.Y={
    esc:esc,
    line:function(i,html,cls){return '<span class="l'+(cls?' '+cls:'')+'" style="--i:'+i+'">'+html+'</span>'},
    kv:function(i,k,v,raw){return Y.line(i,'<span class="k">'+esc(k)+'</span><span class="pu">:</span> '+(raw?v:'<span class="s">'+esc(v)+'</span>'))},
    key:function(i,k){return Y.line(i,'<span class="k">'+esc(k)+'</span><span class="pu">:</span>')},
    item:function(i,k,v,raw){return Y.line(i,'<span class="dash">- </span><span class="k">'+esc(k)+'</span><span class="pu">:</span> '+(raw?v:esc(v)))},
    com:function(i,t){return Y.line(i,'<span class="c"># '+esc(t)+'</span>')},
    blank:function(){return Y.line(0,'','blank')},
    img:function(i,src,href,w,alt,maxw){return '<span class="l imgline" style="--i:'+i+';--w:'+maxw+';--m:'+w[0]*parseFloat(maxw)/100+'px"><a href="'+href+'"><img src="'+src+'" alt="'+esc(alt)+'" width="'+w[0]+'" height="'+w[1]+'" loading="lazy"></a></span>'}
  };
})();
