import './style.css';
import { createOffice } from './office.js';
import {
  BRANDS, LIMIT, OVERHEAD, TALENTS, DISTRICTS, newGame, jobs, odds, rejectionReason,
  clientWins, bookingRevenue, canSpend, scout, assess, hire, budget, endWeek, buildStudio,
} from './season.js';

const root = document.querySelector('#game');
const office = createOffice();
const key = 'model-tycoon-season-v1';
const rooms = {
  scout: ['⌖', '거리 캐스팅'],
  photo: ['◉', '촬영 스튜디오'],
  train: ['✦', '런웨이 연습실'],
  booking: ['◇', '브랜드 캐스팅'],
};
const assignments = { rest: '휴식', test: '테스트 촬영', train0: '런웨이 훈련', train1: '화보 훈련', train2: '광고 훈련' };
const money = amount => amount.toLocaleString('ko-KR') + '만';
const signed = amount => (amount < 0 ? '−' : '+') + money(Math.abs(amount));


function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved?.roster?.length && saved.tasks && saved.bookings) return saved;
  } catch { /* Browser storage can be disabled. */ }
  return newGame();
}

let state = load();
let selectedId = state.roster[0].id;
let room = 'scout';
let showJournal = false;
let street = null;
let focusedCandidate = null;
let premiere = null;
let challenge = null;
let audio;
let sound = false;
let reported = '';

const selected = () => state.roster.find(model => model.id === selectedId) ?? state.roster[0];
const button = (label, action, id = '', disabled = false, style = '') =>
  `<button class="${style}" data-action="${action}" data-id="${id}" type="button" ${disabled ? 'disabled' : ''}>${label}</button>`;

function playSound(success = true) {
  if (!sound) return;
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.setValueAtTime(success ? 620 : 230, audio.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(success ? 880 : 180, audio.currentTime+.15);
    gain.gain.setValueAtTime(.075, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime+.19);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime+.2);
  } catch { /* Audio is optional. */ }
}

function portrait(model) {
  const index = (model.id - 1) % 3 + (model.gender === '남성' ? 3 : 0);
  return `<span role="img" aria-label="${model.name} 초상" class="portrait face-${index}"></span>`;
}
function currentAssignment(model) {
  return state.bookings[model.id]?.name ?? assignments[state.tasks[model.id]] ?? '대기';
}
function journal() {
  const lines = (state.ledger ?? []).slice(-4).reverse();
  return `<div class="journal"><h3>주간 결산</h3>
    ${lines.length ? lines.map(row => `<p>${row.week}주 · ${row.wins}건 <strong>${signed(row.income-row.cost)}</strong></p>`).join('') : '<p>첫 주를 마치면 결산이 기록됩니다.</p>'}
    <h3>운영 기록</h3><ul>${state.log.map(line=>`<li>${line}</li>`).join('')}</ul></div>`;
}

function modelPicker() {
  return `<div class="roster" aria-label="소속 모델">${state.roster.map(model =>
    `<button type="button" class="roster-card" data-action="model" data-id="${model.id}" aria-pressed="${model.id === selectedId}">
      ${portrait(model)}<span><strong>${model.name}</strong><small>${TALENTS[model.focus]} · ${currentAssignment(model)}</small></span>
    </button>`).join('')}</div>`;
}

function profile(model) {
  return `<div class="profile">${portrait(model)}
    <div><h3>${model.name} <small>${model.gender}</small></h3>
    <p>${TALENTS[model.focus]} 특기 · ${model.assessed ? '잠재력 '+model.potential : '잠재력 미확인'}</p>
    <p>컨디션 ${100-model.fatigue}% <meter min="0" max="100" value="${100-model.fatigue}"></meter></p></div></div>
    <div class="skills">${TALENTS.map((label,i)=>`<span>${label} <strong>${model.stats[i]}</strong></span>`).join('')}</div>`;
}

function marketView() {
  const full = state.roster.length >= 5;
  const onStreet = state.market.some(model=>model.kind === 'street');
  return `<p>지역을 골라 신인 후보를 만나세요. 경력자는 계약 제안을 보내 영입할 수 있어요.</p>
    <div class="controls">
      ${DISTRICTS.map((district,i)=>button(district+' · '+TALENTS[i]+' / 90만','street',i,state.visits.street||!canSpend(state,90))).join('')}
      ${street === null && onStreet ? button('거리 캐스팅 현장으로 돌아가기','revisit','',false,'primary') : ''}
      ${button('헤드헌팅 / 180만','head','',state.visits.head||!canSpend(state,180),'special')}
    </div>${full ? '<p>소속 모델 정원 5명을 채웠어요.</p>' : ''}
    ${state.market.filter(model=>model.kind === 'head' || model.id === focusedCandidate).map(model=>`<article class="candidate">${profile(model)}<div class="controls">
      ${model.assessed ? '' : button('테스트 촬영 / 140만','assess',model.id,!canSpend(state,140))}
      ${button((model.kind === 'head' ? '기본 · 58% / ' : '영입 / ')+money(model.fee),'hire',model.id,full||!canSpend(state,model.fee),'primary')}
      ${model.kind === 'head' ? button('우대 · 90% / '+money(model.fee+300),'premium',model.id,full||!canSpend(state,model.fee+300)) : ''}
      </div>${model.kind === 'head' ? '<small>기본 수수료 25% · 우대 수수료 20%</small>' : ''}</article>`).join('')}`;
}

function trainingView(model) {
  return `${profile(model)}<p>이번 주에 어떤 역량을 키울지 정하세요. 연습 타이밍에 성공하면 성장 보너스를 얻어요.</p>
  <div class="controls">
    ${TALENTS.map((label,i)=>button(label+' 훈련 / 150만','train',i,false,state.tasks[model.id]==='train'+i?'primary':'')).join('')}
    ${button('휴식으로 변경','rest',model.id)}
  </div>`;
}

function photoView(model) {
  const works = [...new Set(model.portfolio)];
  const level = state.studio ?? 0;
  return `${profile(model)}<p>촬영은 잠재력을 확인하고 포트폴리오에 남아요. 조명 장비에 투자하면 촬영비를 줄입니다.</p>
  <div class="controls">${button('테스트 촬영 / '+(level ? '150만' : '200만'),'photo',model.id,false,'primary')}
  ${level ? '<span class="badge">조명 장비 설치 완료</span>' : button('조명 장비 구매 / 500만','upgrade','',!canSpend(state,500))}</div>
  <div class="contact-sheet"><h3>포트폴리오</h3>
    ${works.length ? works.map(work=>`<div>${portrait(model)}<span>${work}</span></div>`).join('') : '<p>촬영 또는 캠페인을 완료하면 첫 컷이 생겨요.</p>'}</div>`;
}

function bookingView(model) {
  const listings = jobs(state);
  return `${profile(model)}
    <p>의뢰에 어울리는 모델을 추천하세요. 같은 일감을 두 번 수주하면 고정 거래처가 됩니다.</p>
    <div class="briefs">${listings.map(job=>{
      const assigned = Object.entries(state.bookings).find(([,value])=>value.name===job.name);
      const reason = rejectionReason(model,job);
      const current = assigned?.[0] === String(model.id);
      const blocked = Boolean(reason || assigned && !current);
      return `<article><small>${TALENTS[job.kind]} · 요구 실력 ${job.level}${clientWins(state,job)>=2 ? ' · 고정 거래처' : ''}</small>
        <h3>${job.name}</h3><p>${job.brief}</p><p>${reason || '수주 확률 '+odds(model,job,state)+'% · 수수료 '+money(bookingRevenue(model,job,state))}${job.level>=69 ? ' · 원정비 700만' : ''}</p>
        ${button(current ? '추천 취소' : assigned ? '다른 모델 예약 중' : '이 모델 추천',current ? 'rest' : 'book',current ? model.id : BRANDS.indexOf(job),blocked,current ? '':'primary')}</article>`;
    }).join('')}</div>`;
}

function scene() {
  if (street !== null && room === 'scout' && !state.result) {
    const candidates = state.market.filter(candidate=>candidate.kind === 'street');
    return `<div class="agency-scene street-scene" aria-label="거리 캐스팅 현장">
      <div class="scene-vignette"></div>
      ${button('← 에이전시 복귀','home','','','scene-back')}
      ${candidates.map((candidate,index)=>`<button type="button" aria-label="${candidate.name}에게 다가가기"
        class="street-actor street-actor-${index}" data-action="approach" data-id="${candidate.id}" aria-pressed="${candidate.id===focusedCandidate}">
        ${portrait(candidate)}<span>${candidate.id===focusedCandidate ? candidate.name : '다가가기'}</span></button>`).join('')}
      <div class="scene-title"><span>STREET CASTING</span><strong>${DISTRICTS[street]}</strong></div>
    </div>`;
  }
  return `<div class="agency-scene" aria-label="서울 에이전시">
    <div class="scene-vignette"></div>
    ${Object.entries(rooms).map(([id,[icon,label]])=>`<button type="button" class="room room-${id}" data-action="room" data-id="${id}" aria-pressed="${room===id}"><b aria-hidden="true">${icon}</b><span>${label}</span></button>`).join('')}
    <div class="office-floor" aria-label="에이전시 일과"><span class="office-clock">09:00 출근</span></div>
    <div class="scene-title"><span>SEOUL</span><strong>에이전시</strong></div>
  </div>`;
}

function challengeDialog() {
  if (!challenge) return '';
  return `<dialog open class="challenge" aria-labelledby="challenge-title">
    <div class="challenge-stage ${challenge.kind}">${portrait(selected())}<div class="flash"></div></div>
    <h2 id="challenge-title">${challenge.kind === 'photo' ? '카메라 테스트' : '타이밍 세션'}</h2>
    <p>흰 바늘이 민트색 구간에 들어올 때 버튼을 누르세요.</p>
    <div class="timing" aria-hidden="true"><span></span><i></i></div>
    <div class="controls">${button(challenge.kind==='photo' ? '셔터 누르기':'포즈 맞추기','hit','','','primary')}
    ${button('일정만 잡기','skip')}${button('취소','cancel')}</div>
  </dialog>`;
}

function premiereDialog() {
  if (!premiere) return '';
  return `<dialog open class="challenge premiere" aria-labelledby="premiere-title">
    <div class="challenge-stage"><div class="premiere-cast">${premiere.wins.map(win=>portrait(win.model)).join('')}</div><div class="flash"></div></div>
    <h2 id="premiere-title">${premiere.week}주 차 캠페인 공개</h2>
    <ul>${premiere.wins.map(win=>`<li><strong>${win.model.name}</strong> · ${win.job}</li>`).join('')}</ul>
    <p>주간 손익 ${signed(premiere.income-premiere.cost)}</p>
    ${button('에이전시로 돌아가기','close-premiere','','','primary')}
  </dialog>`;
}

function render() {
  const model = selected();
  const remaining = budget(state);
  const onRoom = {scout:marketView, photo:photoView, train:trainingView, booking:bookingView};
  const prompt = state.week === 1 && !Object.keys(state.tasks).length ?
    '사무실의 모델을 누르고 업무를 지시하세요. 거리로 나가 신인도 만날 수 있어요.' : '모델마다 이번 주 일정을 하나씩 진행할 수 있어요.';
  root.innerHTML = `<div class="shell ${challenge || premiere ? 'is-challenging' : ''}" ${challenge || premiere ? 'inert' : ''}>
    <header class="top"><div class="wordmark">MODEL HOUSE <small>모델 키우기 타이쿤</small></div>
      <div class="hud"><span>주차 <b>${Math.min(state.week,LIMIT)}/${LIMIT}</b></span><span>보유금 <b>${money(state.cash)}</b></span><span>평판 <b>${state.fame}</b></span></div>
      ${button(sound ? '효과음 켜짐' : '효과음 꺼짐','sound')}</header>
    <div class="game-layout">
      <div class="world">
        ${scene()}
        ${modelPicker()}
        <div class="week-footer">
          ${!state.result && remaining > state.cash ? '<p class="budget-warning" role="alert">예정 비용이 보유금을 넘었어요. 훈련·촬영 일정을 줄이거나 원정 의뢰를 취소하면 주를 마감할 수 있어요.</p>' : ''}
          <p>${state.result ? '시즌이 끝났습니다.' : '예정 비용 '+money(remaining)+' · 고정비 '+money(OVERHEAD)+' 포함'}</p>
          <div class="controls">${button(showJournal ? '결산 닫기':'운영 일지','journal')}
          ${state.result ? button('새 시즌 시작','restart','','','primary') : button('주 마감 →','advance','',state.cash<remaining,'primary')}</div>
        </div>
      </div>
      <aside class="workroom">
        <div class="room-title"><span aria-hidden="true">${rooms[room][0]}</span><h2>${showJournal ? '운영 일지' : state.result ? state.result : rooms[room][1]}</h2></div>
        <div class="room-content">
          ${showJournal ? journal() : state.result ?
            `<p>시즌 목표는 현금 4,200만 원과 평판 10입니다.</p><p>최종 현금 <strong>${money(state.cash)}</strong> · 평판 <strong>${state.fame}</strong></p>${journal()}` :
            `<p class="guide">${prompt}</p>${onRoom[room](model)}`}
        </div>
      </aside>
    </div>
    <p class="notification" role="status">${reported || state.log[0]}</p>
    ${import.meta.env.MODE === 'release' ? '' : '<a class="sh-back" href="../">← 프로젝트 대시보드</a>'}
    </div>${challengeDialog()}${premiereDialog()}`;
  office.attach(root.querySelector('.office-floor'), state, selectedId, portrait);
  if (challenge) root.querySelector('[data-action="hit"]')?.focus();
  if (premiere) root.querySelector('[data-action="close-premiere"]')?.focus();
}

function update(focusSelector) {
  try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* Local play remains available. */ }
  render();
  if (focusSelector) root.querySelector(focusSelector)?.focus({preventScroll:true});
}

function schedule(modelId, task, job, score = 0) {
  state.tasks[modelId] = task;
  delete state.bookings[modelId];
  state.performance ??= {};
  state.performance[modelId] = score;
  if (job) {
    state.bookings[modelId] = job;
    office.notify('manager','briefing','브랜드 미팅 준비');
  } else if (task === 'test') office.notify('camera','photo','테스트 촬영 준비');
  else if (task.startsWith('train')) office.notify('coach','train','모델 지도');
}

root.addEventListener('click', event => {
  const target = event.target.closest('button[data-action]');
  if (!target || target.disabled) return;
  const {action,id} = target.dataset;
  const model = selected();
  const previousLog = state.log[0];

  if (action === 'close-premiere') premiere = null;
  else if (action === 'home') street = null;
  else if (action === 'revisit') street = state.streetDistrict ?? state.market.find(entry=>entry.kind === 'street')?.focus ?? 0;
  else if (action === 'approach') {
    focusedCandidate = Number(id);
    reported = '후보의 프로필을 열었어요. 테스트 촬영 또는 영입을 제안할 수 있어요.';
  } else if (action === 'room') { room = id; showJournal = false; if (id !== 'scout') street = null; }
  else if (action === 'model' || action === 'office-model') {
    selectedId = Number(id);
    showJournal = false;
    if (action === 'office-model') room = office.roomFor(id);
  }
  else if (action === 'sound') { sound = !sound; playSound(); }
  else if (action === 'journal') showJournal = !showJournal;
  else if (action === 'restart') { state = newGame(); office.reset(); selectedId = state.roster[0].id; room = 'scout'; showJournal = false; street = null; focusedCandidate = null; reported = ''; }
  else if (state.result) return;
  else if (action === 'street' || action === 'head') {
    scout(state,action,Number(id));
    if (action === 'street' && state.visits.street) {
      street = Number(id);
      focusedCandidate = null;
    }
  }
  else if (action === 'advance') {
    const portfolioLengths = new Map(state.roster.map(entry=>[entry.id,entry.portfolio.length]));
    const bookings = {...state.bookings};
    endWeek(state);
    street = null;
    focusedCandidate = null;
    const total = state.ledger?.at(-1);
    if (total?.wins) {
      const wins = state.roster.filter(entry=>bookings[entry.id] && entry.portfolio.length > portfolioLengths.get(entry.id))
        .map(entry=>({model:entry,job:bookings[entry.id].name}));
      premiere = {...total,wins};
    }
    if (total) reported = total.week+'주 차 · '+total.wins+'건 수주 · 주간 손익 '+signed(total.income-total.cost);
    playSound(Boolean(total?.wins));
  } else if (action === 'train' || action === 'photo') {
    const task = action === 'train' ? 'train'+id : 'test';
    if (state.tasks[model.id] === task) return;
    challenge = {kind:action,task,id:model.id};
  } else if (action === 'hit' || action === 'skip' || action === 'cancel') {
    if (!challenge) return;
    if (action !== 'cancel') {
      const track = root.querySelector('.timing').getBoundingClientRect();
      const needle = root.querySelector('.timing i').getBoundingClientRect();
      const position = (needle.left-track.left+needle.width/2)/track.width;
      const success = action === 'hit' && position >= .43 && position <= .66;
      schedule(challenge.id, challenge.task, null, success ? 2 : 0);
      reported = success ? '타이밍 성공! 이번 일정에 보너스가 적용돼요.' : '주간 일정에 등록했어요.';
      if (action === 'hit') playSound(success);
    }
    challenge = null;
  } else if (action === 'rest') {
    schedule(model.id,'rest');
    reported = model.name+'의 일정을 휴식으로 바꿨어요.';
  } else if (action === 'book') {
    const job = BRANDS[Number(id)];
    if (!jobs(state).includes(job) || rejectionReason(model,job)) return;
    schedule(model.id,'booking',job);
    reported = model.name+'을(를) '+job.name+'에 추천했어요.';
  } else if (action === 'upgrade') buildStudio(state);
  else {
    const candidate = state.market.find(entry=>entry.id===Number(id));
    if (!candidate) return;
    if (action === 'assess') assess(state,candidate);
    else if (action === 'hire' || action === 'premium') hire(state,candidate,action==='premium');
  }

  if (!['advance','restart'].includes(action) && state.log[0] !== previousLog) {
    reported = state.log[0];
    playSound();
  }
  update(`[data-action="${action}"][data-id="${CSS.escape(id)}"]`);
});

root.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !challenge && !premiere) return;
  challenge = null;
  premiere = null;
  update();
});
render();
window.__screen = { id:'agency-season', ready:true };
