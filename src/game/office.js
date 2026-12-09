const stations = {
  lobby: [34, 85], desk: [40, 76], lounge: [19, 84], photo: [30, 44],
  train: [81, 84], briefing: [70, 44], wardrobe: [86, 43],
};
const staff = [
  {id:'manager', name:'매니저', color:'plum', rounds:[['desk','일정 정리'],['briefing','의뢰 검토'],['lounge','휴식']]},
  {id:'coach', name:'트레이너', color:'mint', rounds:[['train','런웨이 점검'],['lounge','휴식'],['wardrobe','의상 준비']]},
  {id:'camera', name:'포토그래퍼', color:'amber', rounds:[['photo','조명 점검'],['desk','촬영 일정 확인'],['photo','장비 정리']]},
];
const modelRounds = [['lobby','출근'],['wardrobe','의상 준비'],['lounge','휴식']];
const modelWork = {
  rest:['lounge','휴식'], test:['photo','테스트 촬영'], train0:['train','워킹 연습'],
  train1:['train','포즈 연습'], train2:['train','표정 연습'], booking:['briefing','브랜드 미팅'],
};
const modelActions = {photo:'photo', train:'train', briefing:'booking', wardrobe:'photo'};
function waypoint(from, target) {
  const upper = target[1] < 60;
  if (from[0] === 50 && from[1] > 46 && from[1] < 83) return [50, upper ? 46 : 83];
  if ((from[1] < 60) === upper) return target;
  if (Math.abs(from[0] - 50) > 1) return [50, from[1]];
  return [50, upper ? 46 : 83];
}

export function createOffice() {
  const actors = new Map();
  let week = 0;
  let startedAt = performance.now();
  let last = startedAt;
  let scene;
  let save;
  let selected;
  let pending;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');

  function draw(actor) {
    actor.node.style.left = actor.at[0] + '%';
    actor.node.style.top = actor.at[1] + '%';
    actor.node.dataset.activity = actor.moving ? 'walk' : actor.station;
    const label = actor.moving ? actor.label + ' 이동' : actor.label;
    const badge = actor.node.querySelector('.office-task');
    if (badge.textContent !== label) {
      badge.textContent = label;
      actor.node.setAttribute('aria-label', actor.name + ' · ' + label);
    }
  }

  function setOrder(character, station, label) {
    if (!character || character.station === station && character.label === label) return;
    character.station = station;
    character.label = label;
  }

  function tick(now) {
    const dt = Math.min(0.08, (now-last)/1000);
    last = now;
    if (scene?.isConnected && !document.hidden) {
      const elapsed = Math.max(0, now - startedAt);
      const phase = (save.result ? 2 : Math.floor(elapsed / 10000) % 3);
      const clock = scene.querySelector('.office-clock');
      const time = ['09:00 출근', '13:00 오후 업무', '17:00 마무리'][phase];
      if (clock.textContent !== time) clock.textContent = time;

      for (const actor of actors.values()) {
        const routine = actor.rounds[phase];
        const assigned = actor.order && actor.model && now - actor.orderedAt > 12000 ?
          ['lounge', actor.order[0] === 'lounge' ? '휴식' : '일정 후 휴식'] : actor.order;
        setOrder(actor, ...(assigned ?? routine));
        const target = stations[actor.station];
        const point = motion.matches ? target : waypoint(actor.at, target);
        const dx = point[0]-actor.at[0], dy = point[1]-actor.at[1];
        const distance = Math.hypot(dx,dy);
        const step = motion.matches ? distance : Math.min(distance,dt*34);
        actor.moving = !motion.matches && distance > .1;
        if (distance > 0) {
          actor.at = [actor.at[0]+dx*step/distance, actor.at[1]+dy*step/distance];
          if (step === distance) actor.at = point;
        }
        draw(actor);
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  function attach(stage, state, selectedId, makePortrait) {
    if (week !== state.week) {
      actors.clear();
      week = state.week;
      startedAt = performance.now();
    }
    save = state;
    scene = stage;
    selected = selectedId;
    if (!stage) return;

    const people = [...staff, ...state.roster.map(model=>({
      id:String(model.id), name:model.name, rounds:modelRounds, color:'rose',
      model, order:modelWork[state.bookings[model.id] ? 'booking' : state.tasks[model.id]],
    }))];
    const ids = new Set(people.map(person=>person.id));
    for (const id of actors.keys()) if (!ids.has(id)) actors.delete(id);
    for (const [index, person] of people.entries()) {
      let actor = actors.get(person.id);
      if (!actor) {
        const node = document.createElement(person.model ? 'button' : 'div');
        node.className = 'office-person office-' + person.color + (person.id === 'camera' ? ' office-camera' : '');
        const lane = person.model ? [-1,1,0,-2,2][index-staff.length] : 0;
        node.style.setProperty('--lane', String(lane));
        if (person.model) {
          node.type = 'button';
          node.dataset.action = 'office-model';
          node.dataset.id = person.id;
        }
        node.innerHTML = `<span class="office-body" aria-hidden="true"><i class="office-leg"></i><i class="office-leg"></i><i class="office-torso"></i>
          ${person.model ? makePortrait(person.model) : '<span class="office-head"></span>'}</span>
          <span class="office-name"></span><span class="office-task"></span>`;
        node.querySelector('.office-name').textContent = person.name;
        actor = {...person, node, at:[...stations[person.rounds[0][0]]], station:person.rounds[0][0], label:person.rounds[0][1]};
        actors.set(person.id, actor);
      }
      if (person.model) {
        const order = state.result ? undefined : person.order;
        if (actor.order !== order) actor.orderedAt = performance.now();
        actor.order = order;
        actor.node.setAttribute('aria-pressed', String(Number(person.id) === selected));
      }
      if (stage !== actor.node.parentNode) stage.append(actor.node);
      draw(actor);
    }
    if (pending) {
      const [id, station, label] = pending;
      const actor = actors.get(id);
      if (actor) {
        const order = [station,label];
        actor.order = order;
        setTimeout(()=>{if(actor.order === order) actor.order = undefined;},6500);
      }
      pending = null;
    }
  }

  return {
    attach,
    roomFor(id) {
      const station = actors.get(String(id))?.station;
      return modelActions[station] ?? 'train';
    },
    notify(id, station, label) { pending = [id, station, label]; },
    reset() { actors.clear(); week = 0; pending = null; },
  };
}
