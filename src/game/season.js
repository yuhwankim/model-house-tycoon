export const LIMIT = 12;
export const OVERHEAD = 160;
export const TALENTS = ['런웨이', '화보', '광고'];
export const DISTRICTS = ['성수', '한남', '홍대'];
const NAMES = ['윤서', '시우', '지안', '도현', '유진', '서진', '태오', '해인', '연우', '이안', '다온', '정원'];
export const BRANDS = [
  {brief:'절제된 표정의 미니멀 룩북', name:'모노 스튜디오 룩북', kind:1, level:23, fee:2100, fame:1},
  {brief:'자연스러운 제품 사용 연기', name:'오브 데일리 커머스', kind:2, level:26, fee:2500, fame:1},
  {brief:'바이어 앞에서 안정적인 워킹', name:'서울 쇼룸 프레젠테이션', kind:0, level:27, fee:2600, fame:1},
  {brief:'카메라 앞에서 여러 표정과 포즈 전환', name:'뮤트 매거진 표지', kind:1, level:43, fee:3900, fame:2},
  {brief:'클로즈업과 반복 촬영에 강한 광고 모델', name:'노베 뷰티 전국 캠페인', kind:2, level:47, fee:5800, fame:3},
  {brief:'쇼의 시작을 맡을 메인 워커', name:'서울 컬렉션 오프닝', kind:0, level:45, fee:4700, fame:2},
  {brief:'국내 메인 런웨이 실적이 있는 모델', name:'밀라노 시즌 캠페인', kind:0, level:69, fee:11500, fame:5},
];
const pick = (max, rng) => Math.floor(rng() * max);

export function candidate(state, kind, focus, rng) {
  const roll = rng();
  const potential = roll < .005 ? 96 + pick(5,rng) : roll < .08 ? 78 + pick(15,rng) : 49 + pick(28,rng);
  const gender = rng() < .5 ? '여성' : '남성';
  const stats = TALENTS.map((_, index) => (kind === 'head' ? 31 : 15) + pick(13,rng) + (focus === index ? 9 : 0));
  return { id:state.nextId++, name:NAMES[pick(NAMES.length,rng)], gender, kind, focus, potential,
    speed: 2 + pick(4,rng), stats, fatigue:0, portfolio:[], assessed:kind === 'head',
    fee:kind === 'head' ? 500 + pick(7,rng)*100 : 120, share:25, invested:0, earned:0 };
}

export function newGame(rng = Math.random) {
  const state = {week:1, cash:4200, fame:0, nextId:1, roster:[], market:[], tasks:{}, bookings:{},
    visits:{}, clients:{}, ledger:[], log:['첫 시즌이 시작됐습니다. 훈련과 수주를 함께 계획하세요.'], result:null};
  state.roster = [candidate(state,'street',2,rng),candidate(state,'street',0,rng)];
  state.roster[0].gender = '여성';
  state.roster[1].gender = '남성';
  return state;
}

export function jobs(state) {
  return BRANDS.filter((job, index) => {
    if (index < 3) return true;
    if (index === 6) return state.fame >= 8 && state.week % 3 === 0;
    return state.fame >= 2 && (index + state.week) % 2 === 0;
  });
}
export function rejectionReason(model, job) {
  if (job.level >= 69 && !model.portfolio.includes('서울 컬렉션 오프닝')) return '서울 컬렉션 오프닝 실적 필요';
  return '';
}

export function clientWins(state, job) {
  return state.clients?.[job.name] ?? 0;
}

export function bookingRevenue(model, job, state) {
  const repeatPremium = clientWins(state, job) >= 2 ? 1.15 : 1;
  return Math.round(job.fee * repeatPremium * model.share / 100);
}

export function odds(model, job, state) {
  if (rejectionReason(model, job)) return 0;
  const fit = model.focus === job.kind ? 12 : 0;
  return Math.max(8, Math.min(96, 62 + (model.stats[job.kind] - job.level)*2 + fit
    + Math.min(12,new Set(model.portfolio).size*3) + Math.min(12, clientWins(state, job)*4) + Math.min(10,state.fame) - Math.floor(model.fatigue/4)));
}
const log = (s,msg) => { s.log = [msg,...s.log].slice(0,14); };
export function canSpend(s, amount) {
  return s.cash >= amount + OVERHEAD;
}
const spend = (s, amount) => {
  if (!canSpend(s, amount)) return false;
  s.cash -= amount;
  return true;
};
export function scout(s, source, focus, rng = Math.random) {
  const visit = source === 'head' ? 'head' : 'street';
  if (s.visits[visit] || !spend(s,source === 'head' ? 180 : 90)) return;
  s.visits[visit] = true;
  if (source === 'street') s.streetDistrict = focus;
  if (source === 'head') focus = pick(3,rng);
  s.market.push(candidate(s,source,focus,rng),candidate(s,source,rng()<.68 ? focus : pick(3,rng),rng));
  log(s,source === 'head' ? '헤드헌팅 후보 2명이 등록됐습니다.' : DISTRICTS[focus]+'에서 후보 2명을 찾았습니다.');
}
export function assess(s, m) {
  if (!m.assessed && spend(s,140)) {
    m.assessed = true;
    m.invested += 140;
    log(s,m.name+' 테스트 촬영을 마쳤습니다.');
  }
}
export function hire(s, m, premium, rng = Math.random) {
  const fee = m.fee + (premium ? 300 : 0);
  if (s.roster.length >= 5 || !canSpend(s, fee)) return;
  s.market = s.market.filter(item => item.id !== m.id);
  if (m.kind === 'head' && rng() >= (premium ? .9 : .58)) {
    log(s,m.name+'이(가) 경쟁 제안을 선택했습니다.');
    return;
  }
  spend(s,fee);
  m.invested += fee;
  if (premium) m.share = 20;
  s.roster.push(m);
  log(s,m.name+' 계약 체결. 에이전시 몫 '+m.share+'%.');
}
export function buildStudio(state) {
  if (!state.studio && spend(state, 500)) {
    state.studio = 1;
    log(state, '조명 장비를 설치했습니다. 소속 모델 테스트 촬영이 150만 원으로 줄었어요.');
  }
}

export function budget(s) {
  return OVERHEAD + Object.values(s.tasks).filter(task => task.startsWith('train')).length * 150
    + Object.values(s.tasks).filter(task => task === 'test').length * (s.studio ? 150 : 200)
    + Object.values(s.bookings).filter(job => job.level >= 69).length * 700;
}

export function endWeek(s, rng = Math.random) {
  const total = budget(s);
  if (s.cash < total) return;
  s.cash -= total;
  s.clients ??= {};
  s.ledger ??= [];
  const settlement = {week:s.week, cost:total, income:0, wins:0};
  const newClientWins = [];
  const openingFame = s.fame;
  for (const model of s.roster) {
    const task = s.tasks[model.id];
    const job = s.bookings[model.id];
    if (job) {
      if (job.level >= 69) model.invested += 700;
      if (rng()*100 < odds(model,job,{...s, fame:openingFame})) {
        const revenue = bookingRevenue(model, job, s);
        settlement.income += revenue;
        settlement.wins++;
        newClientWins.push(job.name);
        s.cash += revenue;
        s.fame += job.fame;
        model.earned += revenue;
        model.portfolio.push(job.name);
        log(s,model.name+' · '+job.name+' 수주 / 수수료 '+revenue+'만 원');
      } else {
        log(s,model.name+' · '+job.name+' 탈락 / '+(model.fatigue >= 40 ? '컨디션 관리 필요' : model.stats[job.kind]<job.level ? '요구 실력에 미달' : '다른 후보가 최종 선정됨'));
      }
      model.fatigue = Math.min(100,model.fatigue+24);
    } else if (task === 'test') {
      model.assessed = true;
      model.invested += s.studio ? 150 : 200;
      model.portfolio.push(s.performance?.[model.id] ? '에디토리얼 테스트 컷' : '스튜디오 테스트');
      model.fatigue = Math.min(100,model.fatigue+10);
      log(s,model.name+' · 테스트 촬영 완료');
    } else if (task?.startsWith('train')) {
      const kind = Number(task.at(-1));
      const gain = Math.max(1,model.speed - Math.floor(model.fatigue/35)) + (s.performance?.[model.id] ?? 0);
      const cap = model.potential - (kind === model.focus ? 0 : 12);
      model.stats[kind] = Math.max(model.stats[kind], Math.min(cap,model.stats[kind]+gain));
      model.invested += 150;
      model.fatigue = Math.min(100,model.fatigue+20);
      log(s,model.name+' · '+TALENTS[kind]+' 훈련 완료');
    } else {
      model.fatigue = Math.max(0,model.fatigue-40);
    }
  }
  for (const client of newClientWins) s.clients[client] = (s.clients[client] ?? 0) + 1;
  s.ledger.push(settlement);
  s.market = [];
  s.tasks = {};
  s.performance = {};
  s.bookings = {};
  s.visits = {};
  delete s.streetDistrict;
  s.week++;
  if (s.week > LIMIT || s.cash < OVERHEAD) {
    s.result = s.week <= LIMIT ? '운영비 부족' : s.cash >= 4200 && s.fame >= 10 ? '시즌 목표 달성' : '시즌 종료';
  }
}
