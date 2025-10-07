(function(){
  const SOL_EL = document.getElementById('sol-price');
  const SOL_CHANGE_EL = document.getElementById('sol-change');
  const BTC_EL = document.getElementById('btc-price');
  const ETH_EL = document.getElementById('eth-price');
  const USD_BALANCE_EL = document.getElementById('usd-balance');
  const HOLDINGS_EL = document.getElementById('holdings');
  const TX_LIST_EL = document.getElementById('tx-list');
  const TX_EMPTY_EL = document.getElementById('tx-empty');
  const LS = 'stellar_capital_demo_v2';

  let state = { usdBalance: 10000, holdings: {}, transactions: [] };
  try { const raw = localStorage.getItem(LS); if (raw) state = JSON.parse(raw); } catch(e){}

  function save(){ try{ localStorage.setItem(LS, JSON.stringify(state)); }catch(e){} }
  function fmt(n){ return '$' + Number(n||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}); }

  async function fetchPrices(){
    try{
      const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=solana,bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true');
      if (!res.ok) throw new Error('API');
      const data = await res.json();
      const sol = data.solana || {};
      const btc = data.bitcoin || {};
      const eth = data.ethereum || {};
      SOL_EL.textContent = sol.usd ? fmt(sol.usd) : '—';
      SOL_CHANGE_EL.textContent = sol.usd_24h_change ? (sol.usd_24h_change.toFixed(2) + '%') : '—';
      SOL_CHANGE_EL.style.background = (sol.usd_24h_change>=0) ? 'rgba(126,240,163,0.12)' : 'rgba(255,139,139,0.10)';
      BTC_EL.textContent = btc.usd ? fmt(btc.usd) : '—';
      ETH_EL.textContent = eth.usd ? fmt(eth.usd) : '—';
      renderHoldings();
    }catch(e){
      console.warn('fetchPrices', e);
    }
  }

  function renderHoldings(){
    USD_BALANCE_EL.textContent = fmt(state.usdBalance);
    const keys = Object.keys(state.holdings || {});
    HOLDINGS_EL.innerHTML = '';
    if (keys.length === 0){
      HOLDINGS_EL.textContent = 'Aucun actif';
      return;
    }
    keys.forEach(k => {
      const qty = state.holdings[k] || 0;
      const div = document.createElement('div');
      div.className = 'holding-card';
      div.innerHTML = '<div>'+k.toUpperCase()+'</div><div style="font-weight:700">'+(qty.toFixed?qty.toFixed(6):qty)+'</div>';
      HOLDINGS_EL.appendChild(div);
    });
  }

  function renderTransactions(){
    TX_LIST_EL.innerHTML = '';
    const txs = state.transactions || [];
    if (txs.length === 0){ TX_EMPTY_EL.style.display = 'block'; return; }
    TX_EMPTY_EL.style.display = 'none';
    txs.forEach(tx => {
      const li = document.createElement('li');
      li.className = 'tx-item';
      li.innerHTML = '<div><strong>'+tx.type+'</strong> '+ (tx.coin?tx.coin.toUpperCase():'') +'</div><div class="muted">'+(tx.amountUsd?fmt(tx.amountUsd):(tx.coinAmount?tx.coinAmount+' '+tx.coin:''))+' • '+(tx.time||'')+'</div>';
      li.addEventListener('click',()=>showDetails(tx));
      TX_LIST_EL.appendChild(li);
    });
  }

  function addTx(t){
    t.id = 'tx_'+Date.now();
    t.time = new Date().toLocaleString();
    state.transactions = [t].concat(state.transactions || []);
    save(); renderTransactions();
  }

  function showDetails(tx){
    document.getElementById('tx-details').textContent = JSON.stringify(tx, null, 2);
    document.getElementById('tx-modal').classList.remove('hidden');
  }
  function closeModal(){ document.getElementById('tx-modal').classList.add('hidden'); }

  document.getElementById('close-modal').addEventListener('click', closeModal);
  document.getElementById('tx-modal').addEventListener('click', closeModal);

  document.getElementById('btn-deposit').addEventListener('click', ()=>{
    const v = parseFloat(prompt('Montant USD à ajouter (test)', '1000'));
    if (isNaN(v)||v<=0) return; state.usdBalance = (state.usdBalance||0)+v; addTx({type:'deposit',amountUsd:v}); save(); renderHoldings(); renderTransactions();
  });
  document.getElementById('btn-withdraw').addEventListener('click', ()=>{
    const v = parseFloat(prompt('Montant USD à retirer (test)', '100'));
    if (isNaN(v)||v<=0) return; if (v>(state.usdBalance||0)){ alert('Solde insuffisant'); return; } state.usdBalance -= v; addTx({type:'withdraw',amountUsd:v}); save(); renderHoldings(); renderTransactions();
  });
  document.getElementById('btn-transfer').addEventListener('click', ()=>{
    const coin = prompt('Pièce à transférer (ex: solana)', 'solana'); const qty = parseFloat(prompt('Quantité', '0.1')); const dest = prompt('Adresse externe (simulée)', 'ADDR');
    if (!coin||isNaN(qty)||qty<=0||!dest) return; const have = state.holdings[coin]||0; if (qty>have){ alert('Quantité insuffisante'); return; } state.holdings[coin]=have-qty; addTx({type:'external_transfer',coin,coinAmount:qty,to:dest}); save(); renderHoldings(); renderTransactions();
  });

  document.getElementById('trade-form').addEventListener('submit', (e)=>{
    e.preventDefault();
    const action = document.getElementById('trade-action').value;
    const coin = document.getElementById('trade-coin').value;
    const amountUsd = parseFloat(document.getElementById('trade-amount').value);
    if (isNaN(amountUsd)||amountUsd<=0){ alert('Montant invalide'); return; }
    // price from last fetch
    fetch('https://api.coingecko.com/api/v3/simple/price?ids='+coin+'&vs_currencies=usd').then(r=>r.json()).then(data=>{
      const price = data[coin] && data[coin].usd ? data[coin].usd : null;
      if (price===null){ alert('Cours indisponible'); return; }
      const coinAmount = amountUsd/price;
      if (action==='buy'){
        if (amountUsd > (state.usdBalance||0)){ alert('Solde USD insuffisant'); return; }
        state.usdBalance -= amountUsd;
        state.holdings[coin] = (state.holdings[coin]||0) + coinAmount;
        addTx({type:'buy',coin,amountUsd,coinAmount,price});
      } else {
        const have = state.holdings[coin]||0;
        if (coinAmount>have){ alert('Quantité insuffisante'); return; }
        state.holdings[coin] = have - coinAmount;
        state.usdBalance += amountUsd;
        addTx({type:'sell',coin,amountUsd,coinAmount,price});
      }
      save(); renderHoldings(); renderTransactions(); document.getElementById('trade-amount').value='';
    }).catch(()=>alert('Erreur récupération prix'));
  });

  // initial render
  renderHoldings(); renderTransactions();
  fetchPrices();
  setInterval(fetchPrices, 10000);

})();