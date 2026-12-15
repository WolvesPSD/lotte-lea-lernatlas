(() => {
  'use strict';
  const catalog = window.LOTTE_CATALOG;
  const languageSupport = window.LOTTE_LANGUAGE_SUPPORT || {};
  const foreignLanguageSubjects = new Set(['en', 'fr', 'es']);
  const lotteKey = 'lotte-progress-v1';
  const legacyLotteKey = 'lotte-lea-local-v1'; // Existing untagged state belonged only to Lotte.
  const gymnasium6Key = 'gymnasium-grade6-progress-v1';
  const params = new URLSearchParams(window.location.search);
  const preview = params.get('preview') === '1';
  const supportedSchoolTypes = new Set(['gymnasium', 'gymnasium-6', 'regelschule', 'gemeinschaftsschule', 'gesamtschule']);
  const gsMode = 'grundschule-1-2026-27';
  const gsContext = Object.freeze({ id: gsMode, school: 'grundschule', grade: '1', year: '2026/27', profile: gsMode, key: 'grundschule-grade1-2026-27-progress-v1', curriculumStatus: 'curricular', localTeachingStatus: 'unknown' });
  supportedSchoolTypes.add(gsMode);
  function resolveInitialSchool(query) {
    const school = query.get('school');
    if (school === 'grundschule') return query.get('grade') === '1' && query.get('year') === '2026-27' ? gsMode : null;
    const mode = school === null ? query.get('profile') === 'lea' ? 'regelschule' : 'gymnasium' : school !== gsMode && supportedSchoolTypes.has(school) ? school : null;
    if (mode === 'gymnasium' || mode === 'gymnasium-6') {
      const grade = mode === 'gymnasium-6' ? '6' : '7';
      if (query.has('grade') && query.get('grade') !== grade) return null;
      if (query.has('year') && query.get('year') !== '2026-27') return null;
      return mode;
    }
    // Other legacy school routes remain unavailable; explicit class/year never maps to Gym.
    return query.has('grade') || query.has('year') ? null : mode;
  }
  let activeSchoolType = resolveInitialSchool(params);
  let activeProfile = activeSchoolType === gsMode ? gsMode : activeSchoolType === 'gymnasium' || activeSchoolType === 'gymnasium-6' ? 'lotte' : 'lea';
  let activeGymMode = activeSchoolType === gsMode ? gsMode : activeSchoolType === 'gymnasium-6' ? 'gymnasium-6' : activeProfile === 'lotte' ? 'gymnasium' : null;
  let contextEpoch = 0;
  const isGs = () => activeSchoolType === gsMode && activeGymMode === gsMode;
  const learningContextAvailable = () => activeProfile === 'lotte' || (activeProfile === gsMode && isGs());
  function storageDescriptor(mode) {
    if (mode === gsMode) return { key: gsContext.key, profile: gsMode, localVersion: 1, backupVersion: 3 };
    if (mode === 'gymnasium-6') return { key: gymnasium6Key, profile: 'gymnasium-6', localVersion: 1, backupVersion: 2 };
    if (mode === 'gymnasium') return { key: lotteKey, profile: 'lotte', localVersion: 1, backupVersion: 1 };
    return null;
  }
  function classificationLabel(curriculumStatus, localTeachingStatus, optionalStep = false, privateWork = false) {
    let text = curriculumStatus === 'curricular' ? 'Lehrplaninhalt' : curriculumStatus === 'outside-curriculum' && localTeachingStatus === 'evidenced' ? 'Zusätzlicher Unterricht im belegten Kontext' : 'Lehrplan- und Fachzuordnung offen';
    if (curriculumStatus === 'curricular') text += localTeachingStatus === 'teacher-shortage' ? ' · Unterrichtsausfall ändert den Lehrplanstatus nicht' : localTeachingStatus === 'unknown' ? ' · Unterricht vor Ort unbekannt' : '';
    if (optionalStep) text += ' · einzelne Hilfe freiwillig';
    if (privateWork) text += ' · privater Arbeitsweg ohne Speicherung';
    return text;
  }
  const hasMaterialGuide = topic => topic != null && Object.hasOwn(topic, 'materialGuide');
  const materialGuideIds = new Set(catalog.topics.filter(hasMaterialGuide).map(topic => topic.id));
  const guideTopicFields = new Set([
    'id', 'subjectId', 'title', 'released', 'draftOnly', 'schoolModes', 'materialOnly',
    'levelStatus', 'levelLabel', 'scope', 'prerequisite', 'tasks', 'releaseEvidence', 'materialGuide'
  ]);
  const nonemptyGuideText = value => typeof value === 'string' && value.trim().length > 0;
  const guideShape = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

  function guideSourceUrl(value) {
    if (typeof value !== 'string' || !value.startsWith('https://')) return null;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url : null;
    } catch { return null; }
  }

  function validGuideBlock(block, role, topicId) {
    switch (block?.type) {
      case 'heading':
      case 'paragraph':
        return guideShape(block, ['type', 'text']) && nonemptyGuideText(block.text);
      case 'orderedList':
      case 'bulletList':
        return guideShape(block, ['type', 'items']) && Array.isArray(block.items)
          && block.items.length > 0 && [...block.items].every(nonemptyGuideText);
      case 'sourceParagraph':
        if (!guideShape(block, ['type', 'text', 'links']) || !nonemptyGuideText(block.text)
          || !Array.isArray(block.links) || !block.links.length) return false;
        if (role !== 'adult') {
          // Only these reviewed cases may carry their exact child-view source links.
          const approved = topicId === 'ma-cestiuspyramide-flaechen-kanten' ? new Set([
            "https://www.turismoroma.it/sites/default/files/Piramide%20Cestia%20Ph.%20Fabio%20Caricchia.jpg",
            "https://www.turismoroma.it/en/places/pyramid-caius-cestius"
          ]) : topicId === 'ma-dendur-tempelgrundriss' ? new Set([
            "https://www.metmuseum.org/essays/temple-of-dendur-architecture-and-ritual"
          ]) : topicId === 'ge-m2-generaldirektorium-recherche' ? new Set([
            "https://www.hiko-berlin.de/generaldirektorium-1722",
            "https://gsta.preussischer-kulturbesitz.de/recherche/thematischer-wegweiser/generaldirektorium.html"
          ]) : topicId === 'ge-h02b-tenochtitlan-1521-versorgung' ? new Set([
            "https://www.historians.org/resource/the-conquest-of-mexico-timeline/"
          ]) : null;
          if (role !== 'child' || !approved || block.links.length !== approved.size
            || new Set(block.links.map(link => link?.url)).size !== approved.size
            || !block.links.every(link => approved.has(link?.url))) return false;
        }
        return [...block.links].every(link => guideShape(link, ['label', 'url']) && nonemptyGuideText(link.label)
          && block.text.includes(link.label) && guideSourceUrl(link.url))
          && new Set(block.links.map(link => link.label)).size === block.links.length;
      default:
        return false;
    }
  }

  function validMaterialGuide(topic) {
    // An opted-in topic may only carry navigation metadata and static role content.
    if (!Object.keys(topic).every(key => guideTopicFields.has(key)) || topic.materialOnly !== true
      || !Array.isArray(topic.tasks) || topic.tasks.length !== 0
      || !guideShape(topic.materialGuide, ['child', 'adult'])) return false;
    if (![topic.id, topic.title, topic.scope, topic.levelStatus].every(nonemptyGuideText)
      || !catalog.subjects.some(subject => subject.id === topic.subjectId)
      || typeof topic.released !== 'boolean') return false;
    if (['levelLabel', 'prerequisite'].some(field => Object.hasOwn(topic, field)
      && !nonemptyGuideText(topic[field]))) return false;
    if (Object.hasOwn(topic, 'schoolModes') && (!Array.isArray(topic.schoolModes)
      || !topic.schoolModes.length || ![...topic.schoolModes].every(nonemptyGuideText))) return false;
    if (topic.released && (!nonemptyGuideText(topic.releaseEvidence?.competencyRef)
      || !nonemptyGuideText(topic.releaseEvidence?.checkedAt))) return false;
    return ['child', 'adult'].every(role => {
      const blocks = topic.materialGuide[role];
      return Array.isArray(blocks) && blocks.length > 0
        && (!['ma-cestiuspyramide-flaechen-kanten', 'ma-dendur-tempelgrundriss', 'ge-m2-generaldirektorium-recherche', 'ge-h02b-tenochtitlan-1521-versorgung'].includes(topic.id) || role !== 'child'
          || blocks.filter(block => block?.type === 'sourceParagraph').length === 1)
        && [...blocks].every(block => validGuideBlock(block, role, topic.id));
    });
  }

  // Legacy topics belong to Klasse 7. A Klasse-6 topic needs an explicit, reviewed schoolModes entry.
  const topicsForMode = mode => catalog.topics.filter(topic => (topic.released || preview)
    && (Array.isArray(topic.schoolModes) ? topic.schoolModes.includes(mode) : mode === 'gymnasium')
    && (!hasMaterialGuide(topic) || validMaterialGuide(topic)));
  let availableTopics = topicsForMode(activeGymMode);
  let topicById = new Map(availableTopics.map(topic => [topic.id, topic]));
  const subjectById = new Map(catalog.subjects.map(subject => [subject.id, subject]));
  const visibleSubjects = () => catalog.subjects.filter(subject =>
    (activeGymMode !== gsMode || availableTopics.some(topic => topic.subjectId === subject.id)) &&
    (!Array.isArray(subject.schoolModes) || subject.schoolModes.includes(activeGymMode))
    && (activeGymMode !== 'gymnasium-6' || subject.schoolModes?.includes('gymnasium-6')
      || availableTopics.some(topic => topic.subjectId === subject.id)));
  const levelLabels = {
    'grade6': 'Klasse 6 · Unterrichtsstand offen',
    'grade7': 'Klasse 7 · Unterrichtsstand offen',
    'grade78-flex': 'Klasse 7/8 · Unterrichtsfolge offen',
    'grade8-outlook': 'Zielstand Ende Klasse 8 · Unterrichtsfolge offen',
    'grade6-bridge': 'Grundlage Klasse 6 · MNT-Brücke',
    'additional-unclear': 'Fach- oder Planzuordnung offen'
  };
  const isGrade6Review = topic => topic.releaseEvidence?.gradeBand === '6-Grundlage, 7-Wiederholung' || topic.levelStatus === 'grade6-bridge';
  const stagedUpdateMarker = topic => topic.stagedUpdate?.markerKey || `${topic.tasks[0].id}-update-gezeigt`;
  const progressiveStages = topic => topic.progressiveTasks?.stages || [];
  const progressiveAnswered = (stage, answers) => stage.taskIds.every(id => typeof answers[id] === 'string' && answers[id].trim());
  function progressiveCommittedCount(topic, answers = state.answers) {
    let count = 0;
    for (const stage of progressiveStages(topic)) {
      if (!stage.marker || answers[stage.marker] !== 'ja' || !progressiveAnswered(stage, answers)) break;
      count++;
    }
    return count;
  }
  function progressiveTaskAvailable(topic, taskId) {
    const index = progressiveStages(topic).findIndex(stage => stage.taskIds.includes(taskId));
    return index >= 0 && index <= progressiveCommittedCount(topic);
  }
  function validateProgressiveAnswers(topic, answers) {
    let previousCommitted = true;
    for (const stage of progressiveStages(topic)) {
      const marked = stage.marker && answers[stage.marker] === 'ja';
      const hasAnswer = stage.taskIds.some(id => typeof answers[id] === 'string' && answers[id].trim());
      if ((!previousCommitted && (marked || hasAnswer)) || (marked && !progressiveAnswered(stage, answers)))
        throw new Error('Die Sicherung enthält unvollständige Phasenfreigaben.');
      previousCommitted = previousCommitted && Boolean(marked);
    }
  }
  function validateImportedPhaseAnswers(topic, answers) {
    if (topic.progressiveTasks) { validateProgressiveAnswers(topic, answers); return; }
    const marked = key => answers[key] === 'ja';
    const requirePhase = (marker, ids = [], predecessors = []) => {
      if (marked(marker) && (!ids.every(id => typeof answers[id] === 'string' && answers[id].trim())
          || !predecessors.every(marked)))
        throw new Error('Die Sicherung enthält unvollständige Freigaben für „' + topic.title + '“. Sie passt möglicherweise zu einer älteren Aufgabenfassung. Der bisherige Stand und die Datei bleiben unverändert.');
    };
    const first = topic.tasks[0]?.id;
    if (topic.strategyCycles) {
      const flow = topic.strategyCycles;
      requirePhase(flow.variantMarker, flow.mainTaskIds, flow.mainCycles.map(cycle => cycle.initialMarker));
      for (const cycle of [...flow.mainCycles, ...flow.variantCycles]) {
        const predecessors = flow.variantCycles.includes(cycle) ? [flow.variantMarker] : [];
        requirePhase(cycle.initialMarker, [cycle.initialTaskId], predecessors);
        requirePhase(cycle.cardMarker, [], [cycle.initialMarker, ...predecessors]);
      }
    } else if (topic.imageStory) {
      const second = topic.tasks[1].id;
      requirePhase(first + '-bilder-gezeigt', [first]);
      requirePhase(second + '-fortsetzung-gezeigt', [second], [first + '-bilder-gezeigt']);
      requirePhase(first + '-update-gezeigt', topic.tasks.slice(0, -1).map(task => task.id), [first + '-bilder-gezeigt', second + '-fortsetzung-gezeigt']);
    } else if (topic.firstTaskGate) {
      requirePhase(first + '-erste-stufe-gezeigt', [first]);
      requirePhase(first + '-update-gezeigt', topic.tasks.slice(0, -1).map(task => task.id), [first + '-erste-stufe-gezeigt']);
    } else if (topic.stagedPrompt) {
      requirePhase(first + '-kontext-gezeigt', [first]);
    } else if (topic.stagedReading) {
      requirePhase(first + '-text-gezeigt', [first]);
      requirePhase(first + '-update-gezeigt', topic.tasks.slice(1, -1).filter(task => !topic.stagedReading.optionalMainTaskIds?.includes(task.id)).map(task => task.id), [first + '-text-gezeigt']);
    } else if (topic.stagedUpdate) {
      requirePhase(stagedUpdateMarker(topic), topic.tasks.slice(0, topic.stagedUpdate.mainTaskCount ?? topic.tasks.length - 1).map(task => task.id));
    }
  }
  const levelLabel = topic => activeGymMode === 'gymnasium-6'
    ? (topic.grade6Label || 'Klasse 6 · Unterrichtsstand offen')
    : topic.levelLabel || (topic.levelStatus === 'grade6-bridge'
    ? levelLabels['grade6-bridge']
    : isGrade6Review(topic)
    ? 'Grundlagen Klasse 6 · Wiederholung'
    : levelLabels[topic.levelStatus] || 'Jahrgangsbezug offen');
  const mbiYearNote = topic => activeGymMode !== 'gymnasium-6' && topic.subjectId === 'mbi' && topic.levelStatus === 'grade78-flex' && !isGrade6Review(topic)
    ? 'MBI ist in Klasse 7 eingeführt. Dieses Teilziel hat den Zielstand Ende Klasse 8; welche Teile jetzt im Unterricht vorkommen, ist unbekannt.'
    : '';
  const matchesStage = (topic, stage) => stage === 'all'
    || (stage === 'grade7-and-flex' ? topic.levelStatus === 'grade7' || (topic.levelStatus === 'grade78-flex' && !isGrade6Review(topic))
    : stage === 'grade6-review' ? isGrade6Review(topic)
      : topic.levelStatus === stage && (stage !== 'grade78-flex' || !isGrade6Review(topic)));
  const $ = selector => document.querySelector(selector);
  const create = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value != null) el.textContent = String(value);
    return el;
  };
  const appendText = (parent, tag, className, value) => {
    const el = create(tag, className, value);
    parent.append(el);
    return el;
  };
  function appendSourceCards(parent, cards, forPrint = false, heading = 'Quellenkarten') {
    const group = create('section', forPrint ? 'print-source-cards' : 'learning-source-cards');
    appendText(group, 'h3', '', heading);
    for (const card of cards) {
      const item = create('article', 'learning-source-card');
      appendText(item, 'h4', '', card.title);
      appendText(item, 'p', '', card.text);
      if (card.sourceUrl) {
        const link = create('a', 'source-link', `${card.sourceLabel} ↗`);
        link.href = card.sourceUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        item.append(link);
      } else if (card.sourceLabel) appendText(item, 'p', 'muted', card.sourceLabel);
      if (card.additionalSourceUrl) {
        const extra = create('a', 'source-link', `${card.additionalSourceLabel} ↗`);
        extra.href = card.additionalSourceUrl;
        extra.target = '_blank';
        extra.rel = 'noopener noreferrer';
        item.append(extra);
      }
      appendText(item, 'p', 'muted', card.sourceNote);
      if (forPrint && card.sourceUrl) appendText(item, 'p', 'print-source-url', card.publicUrl || card.sourceUrl);
      if (forPrint && card.additionalSourceUrl) appendText(item, 'p', 'print-source-url', card.additionalSourceUrl);
      group.append(item);
    }
    parent.append(group);
  }

  function appendMaterialGuide(parent, topic, role, forPrint = false) {
    const guide = create('div', 'material-guide-content');
    for (const block of topic.materialGuide[role]) {
      if (block.type === 'heading') {
        appendText(guide, 'h3', '', block.text);
      } else if (block.type === 'orderedList' || block.type === 'bulletList') {
        const list = create(block.type === 'orderedList' ? 'ol' : 'ul');
        for (const text of block.items) appendText(list, 'li', '', text);
        guide.append(list);
      } else {
        appendText(guide, 'p', '', block.text);
        if (block.type === 'sourceParagraph') for (const source of block.links) {
          if (forPrint) {
            appendText(guide, 'p', 'print-source-url', source.url);
          } else {
            if (topic.id === 'ge-h02b-tenochtitlan-1521-versorgung' && role === 'adult' && source !== block.links[0]) guide.append(document.createTextNode(' · '));
            const link = create('a', 'source-link', source.label);
            link.href = guideSourceUrl(source.url).href;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            guide.append(link);
          }
        }
      }
    }
    parent.append(guide);
  }
  const initial = { selected: [], active: null, answers: {} };
  let state = load();
  $('#release-status').textContent = preview
    ? 'Interner Prüfmodus · diese Ansicht kann ungeprüfte Aufgaben enthalten.'
    : availableTopics.length
      ? `${availableTopics.length} intern geprüfte Übungsthemen verfügbar · Die Jahresabdeckung ist noch im Aufbau.`
      : 'Noch keine intern geprüften Übungsmodule. Interne Prüfaufgaben sind in dieser Ansicht gesperrt.';
  $('#choose-description').textContent = preview
    ? 'Interner Prüfmodus: Zusätzlich sind gesperrte Entwürfe zur Technik- und Fachprüfung sichtbar.'
    : availableTopics.length
      ? 'Wähle ein Thema aus eurem Unterricht oder eines, das du zusätzlich üben möchtest. Bei jedem Thema steht, für welchen Jahrgang es gedacht ist und worauf es sich stützt.'
      : 'Intern geprüfte Übungsmodule werden hier nach Prüfung auswählbar.';
  if (!preview && availableTopics.length === 0) $('#home-lead').textContent = 'Die Übungsmodule werden intern geprüft. Bis zur Freigabe sind hier keine Lernaufgaben verfügbar.';
  function load() {
    try {
      const descriptor = storageDescriptor(activeGymMode);
      if (!descriptor) return structuredClone(initial);
      const raw = activeGymMode === 'gymnasium' ? localStorage.getItem(lotteKey) ?? localStorage.getItem(legacyLotteKey) : localStorage.getItem(descriptor.key);
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1) return structuredClone(initial);
      if (activeGymMode === gsMode ? parsed.profile !== gsMode || parsed.contextId !== gsMode : activeGymMode === 'gymnasium-6' ? parsed.profile !== 'gymnasium-6' : parsed.profile !== undefined && parsed.profile !== 'lotte') return structuredClone(initial);
      if (activeGymMode === gsMode && (!parsed.answers || typeof parsed.answers !== 'object' || Array.isArray(parsed.answers) || Object.keys(parsed.answers).length)) return structuredClone(initial);
      const selected = Array.isArray(parsed.selected) ? [...new Set(parsed.selected.filter(id => topicById.has(id)))] : [];
      const active = selected.includes(parsed.active) ? parsed.active : selected[0] || null;
      const answers = parsed.answers && typeof parsed.answers === 'object' && !Array.isArray(parsed.answers) ? parsed.answers : {};
      return { selected, active, answers };
    } catch { return structuredClone(initial); }
  }
  function writeState(nextState, mode = activeGymMode) {
    const descriptor = storageDescriptor(mode);
    if (!descriptor) throw new Error('Kein freigegebener Speicherbereich.');
    if (mode === gsMode && Object.keys(nextState.answers).length) throw new Error('Dieser Materialweg speichert keine Antworten.');
    localStorage.setItem(descriptor.key, JSON.stringify({ version: 1, profile: descriptor.profile, ...(mode === gsMode ? { contextId: gsMode } : {}), ...nextState }));
  }
  function commitGsState(nextState) {
    try { writeState(nextState); }
    catch { $('#storage-status').textContent = 'Die Auswahl konnte nicht gespeichert werden. Der bisherige Stand bleibt erhalten.'; return false; }
    state = nextState; return true;
  }
  function activateTopic(id) {
    if (isGs()) return commitGsState({ ...state, active: id });
    state.active = id; save(); return true;
  }
  function save() {
    if (!learningContextAvailable()) return;
    try { writeState(state); }
    catch { const status = $('#storage-status'); if (status) status.textContent = 'Speichern ist in diesem Browser gerade nicht möglich.'; }
    refreshProgressIndicators();
  }
  function isMaterialOnly(topic) {
    return topic?.materialOnly === true && Array.isArray(topic.tasks) && topic.tasks.length === 0;
  }

  function isPaperAccessOnly(topic) {
    return isMaterialOnly(topic) && topic.practice?.outputMode === 'paper-access-only';
  }

  function isMapMaterial(topic) {
    return isMaterialOnly(topic) && topic.materialFormat === 'interactive-map';
  }
  function materialRouteLabel(topic) {
    if (hasMaterialGuide(topic)) return 'Freiwillige Anleitung';
    return isMapMaterial(topic) ? 'Kartenarbeit' : 'Papier-/Praxisweg';
  }
  function refreshProgressIndicators() {
    for (const section of document.querySelectorAll('.auto-check-card[data-topic-id]')) {
      const topic = topicById.get(section.dataset.topicId);
      if (topic) section.hidden = autoCheckLocked(topic);
    }
    for (const tab of document.querySelectorAll('.topic-tab[data-topic-id]')) {
      const topic = topicById.get(tab.dataset.topicId);
      if (!topic) continue;
      const answered = topic.tasks.filter(task => String(state.answers[task.id] || '').trim()).length;
      const progress = tab.querySelector('small');
      if (progress) progress.textContent = isMaterialOnly(topic) ? materialRouteLabel(topic) : topic.practiceBeforeLastTask
        ? `${answered} von ${topic.tasks.length} Notizfeldern · Praxis separat`
        : `${answered} von ${topic.tasks.length} beantwortet`;
    }
  }
  function commitPhaseMarker(marker, trigger) {
    if (!learningContextAvailable()) return false;
    const nextState = { ...state, answers: { ...state.answers, [marker]: 'ja' } };
    try { writeState(nextState); }
    catch {
      let status = trigger.previousElementSibling;
      if (!status?.classList.contains('phase-storage-status')) {
        status = create('p', 'learning-step-note phase-storage-status');
        status.setAttribute('aria-live', 'polite');
        trigger.before(status);
      }
      status.textContent = 'Freigabe konnte nicht gespeichert werden. Weitere Inhalte bleiben geschlossen. Bewahre deine Antworten auf und versuche es erneut, wenn Speichern wieder möglich ist.';
      status.hidden = false;
      status.scrollIntoView({ block: 'nearest' });
      return false;
    }
    state = nextState;
    refreshProgressIndicators();
    const status = trigger.previousElementSibling;
    if (status?.classList.contains('phase-storage-status')) status.hidden = true;
    return true;
  }
  function button(label, callback, className = '') {
    const el = create('button', className, label);
    el.type = 'button';
    el.addEventListener('click', callback);
    return el;
  }
  const voiceGuideNames = { home: 'Start', choose: 'Themen', work: 'Lernen', adult: 'Erwachsenenbereich', feedback: 'Rückmeldung', backup: 'Sicherung' };
  const voiceGuideAudio = new Audio();
  voiceGuideAudio.preload = 'none';
  let activeVoiceGuide = null;
  const overviewGuideButton = $('#voice-guide-overview');
  const areaGuideButton = $('#voice-guide-area');
  const backupGuideButton = create('button', 'inline-voice-guide', 'Sicherung erklären');
  backupGuideButton.id = 'voice-guide-backup';
  backupGuideButton.type = 'button';
  backupGuideButton.dataset.voiceGuide = 'backup';
  backupGuideButton.setAttribute('aria-pressed', 'false');
  $('#backup-heading').after(backupGuideButton);
  const voiceGuideStatus = $('#voice-guide-status');
  function updateVoiceGuideButtons() {
    overviewGuideButton.textContent = activeVoiceGuide === 'overview' ? 'Einführung stoppen' : 'Einführung hören';
    overviewGuideButton.setAttribute('aria-pressed', String(activeVoiceGuide === 'overview'));
    const area = areaGuideButton.dataset.voiceGuide;
    areaGuideButton.textContent = activeVoiceGuide === area ? 'Erklärung stoppen' : `${voiceGuideNames[area]} erklären`;
    areaGuideButton.setAttribute('aria-pressed', String(activeVoiceGuide === area));
    backupGuideButton.textContent = activeVoiceGuide === 'backup' ? 'Erklärung stoppen' : 'Sicherung erklären';
    backupGuideButton.setAttribute('aria-pressed', String(activeVoiceGuide === 'backup'));
  }
  function stopVoiceGuide(clearStatus = true) {
    voiceGuideAudio.pause();
    voiceGuideAudio.removeAttribute('src');
    voiceGuideAudio.load();
    activeVoiceGuide = null;
    if (clearStatus) voiceGuideStatus.textContent = '';
    updateVoiceGuideButtons();
  }
  async function toggleVoiceGuide(key) {
    if (isGs() && ['choose', 'work'].includes(key)) { stopVoiceGuide(); return; }
    if (activeVoiceGuide === key) { stopVoiceGuide(); return; }
    stopLanguageAudio();
    stopVoiceGuide();
    if (key !== 'overview' && !Object.prototype.hasOwnProperty.call(voiceGuideNames, key)) return;
    activeVoiceGuide = key;
    voiceGuideAudio.src = `assets/de-guide-${key}.wav`;
    voiceGuideStatus.textContent = 'Hörhilfe wird abgespielt.';
    updateVoiceGuideButtons();
    try { await voiceGuideAudio.play(); }
    catch {
      if (activeVoiceGuide === key) {
        stopVoiceGuide(false);
        voiceGuideStatus.textContent = 'Hörhilfe konnte nicht gestartet werden.';
      }
    }
  }
  for (const control of [overviewGuideButton, areaGuideButton, backupGuideButton]) {
    control.addEventListener('click', () => toggleVoiceGuide(control.dataset.voiceGuide));
  }
  voiceGuideAudio.addEventListener('ended', () => stopVoiceGuide());
  window.addEventListener('pagehide', () => stopVoiceGuide());
  const languageAudio = new Audio();
  languageAudio.preload = 'none';
  let activeLanguageButton = null;
  function stopLanguageAudio() {
    languageAudio.pause();
    languageAudio.removeAttribute('src');
    languageAudio.load();
    if (activeLanguageButton) {
      activeLanguageButton.textContent = activeLanguageButton.dataset.startLabel;
      activeLanguageButton.setAttribute('aria-pressed', 'false');
      activeLanguageButton = null;
    }
  }
  function appendLanguageClip(parent, clip) {
    if (!clip?.path || !clip?.label) return null;
    const control = create('div', 'language-audio-control');
    const play = button(`${clip.label} anhören`, async () => {
      if (activeLanguageButton === play) { stopLanguageAudio(); return; }
      stopVoiceGuide();
      stopLanguageAudio();
      activeLanguageButton = play;
      play.textContent = 'Anhören stoppen';
      play.setAttribute('aria-pressed', 'true');
      languageAudio.src = clip.path;
      try { await languageAudio.play(); }
      catch { if (activeLanguageButton === play) { stopLanguageAudio(); status.textContent = 'Die Aufnahme konnte nicht gestartet werden.'; } }
    }, 'inline-voice-guide');
    play.dataset.startLabel = play.textContent;
    play.setAttribute('aria-pressed', 'false');
    const status = appendText(control, 'span', 'visually-hidden', '');
    status.setAttribute('role', 'status');
    control.prepend(play);
    parent.append(control);
    return control;
  }
  function appendLanguageClips(parent, topic, phase) {
    const clips = languageSupport[topic.id]?.clips || [];
    const controls = clips.filter(clip => clip.phase === phase && (!clip.surface || clip.surface === 'app')).map(clip => appendLanguageClip(parent, clip)).filter(Boolean);
    return controls;
  }
  function appendAdultLanguageSupport(parent, topic, forPrint = false) {
    const support = languageSupport[topic.id];
    if (!support || !foreignLanguageSubjects.has(topic.subjectId)) return;
    const translations = support.translations || {};
    const asText = value => Array.isArray(value) ? value.join('\n') : typeof value === 'string' ? value : '';
    const parts = [
      ['Ausgangstext auf Deutsch', translations.initialDe],
      ['Text nach der ersten Vermutung auf Deutsch', translations.afterPredictionDe],
      ['Spätere Änderung auf Deutsch', translations.afterMainDe],
      ['Muster und feste Redeteile auf Deutsch', translations.adultSolutionDe],
      ['Feste Vorlesestelle auf Deutsch', translations.fixedReadAloudDe]
    ].map(([heading, value]) => [heading, asText(value)]).filter(([, value]) => value.trim());
    if (!parts.length && !(support.clips || []).length) return;
    const panel = create('section', forPrint ? 'print-language-help' : 'adult-language-help');
    appendText(panel, 'h3', '', 'Sprachhilfe auf Deutsch');
    if (support.draft) appendText(panel, 'p', 'muted', 'Redaktionelle Arbeitsfassung: Übersetzungen und Aufnahmen sind noch nicht vollständig geprüft.');
    else if (support.audioPending) appendText(panel, 'p', 'muted', 'Die deutschen Fassungen sind ergänzt. Weitere anklickbare Aussprachehilfen werden noch geprüft.');
    appendText(panel, 'p', 'muted', 'Nur für Erwachsene. Spätere Texte und Muster erst nach der eigenen Bearbeitung besprechen.');
    for (const [heading, value] of parts) {
      appendText(panel, 'h4', '', heading);
      appendText(panel, 'p', 'language-translation', value);
    }
    if (!forPrint) for (const clip of support.clips || []) appendLanguageClip(panel, clip);
    parent.append(panel);
  }
  languageAudio.addEventListener('ended', stopLanguageAudio);
  window.addEventListener('pagehide', stopLanguageAudio);
  function show(view) {
    stopVoiceGuide();
    stopLanguageAudio();
    if (activeProfile === 'lea') view = 'lea';
    if (view === 'lea' && activeProfile !== 'lea') view = 'home';
    overviewGuideButton.hidden = view !== 'home';
    areaGuideButton.hidden = !['home', 'choose', 'work', 'adult', 'feedback'].includes(view) || (isGs() && ['choose', 'work'].includes(view));
    if (!areaGuideButton.hidden) areaGuideButton.dataset.voiceGuide = view;
    updateVoiceGuideButtons();
    document.body.dataset.view = view;
    for (const el of document.querySelectorAll('.view')) el.hidden = el.id !== `${view}-view`;
    for (const el of document.querySelectorAll('[data-nav]')) el.setAttribute('aria-current', el.dataset.nav === view ? 'page' : 'false');
    if (view === 'home') renderHome();
    if (view === 'choose') renderChoose();
    if (view === 'work') renderWork();
    if (view === 'adult') renderAdult();
    if (view === 'feedback') clearGuideFeedbackReference();
    window.scrollTo({ top: 0, behavior: 'instant' });
    const heading = $(`#${view}-view h1`);
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }
  document.querySelectorAll('[data-nav]').forEach(el => el.addEventListener('click', () => show(el.dataset.nav)));
  // Closed UI adapter: these are existing contexts, not a new grade/content registry.
  function adapterMode(school, grade) {
    if (school === 'grundschule') return grade === '1' ? gsMode : null;
    if (school === 'gymnasium') return grade === '6' ? 'gymnasium-6' : grade === '7' ? 'gymnasium' : null;
    return ['regelschule', 'gemeinschaftsschule', 'gesamtschule'].includes(school) && grade === '' ? school : null;
  }
  function syncContextControls(mode) {
    const gym = mode === 'gymnasium' || mode === 'gymnasium-6', gs = mode === gsMode;
    // Preserve accepted Gym6/7 cards; no inherited MBI cards in GS or unavailable contexts.
    for (const id of ['mbi-cards-home', 'mbi-cards-adult']) $('#' + id).hidden = !gym;
    $('#school-choice').value = gs ? 'grundschule' : gym ? 'gymnasium' : supportedSchoolTypes.has(mode) ? mode : '';
    const grade = $('#grade-choice'); grade.replaceChildren();
    for (const [value, label] of [['', gym || gs ? 'Klasse wählen' : 'Noch keine Klasse verfügbar'], ...(gs ? [['1','1']] : gym ? [['6','6'],['7','7']] : [])]) { const option = create('option', '', label); option.value = value; grade.append(option); }
    grade.value = gs ? '1' : gym ? mode === 'gymnasium-6' ? '6' : '7' : ''; grade.disabled = !(gym || gs);
    $('#context-year-label').textContent = gs ? 'Schuljahr 2026/27' : '';
    $('#context-selection-status').textContent = gs ? 'Ein Materialweg · Orientierung bis Ende Schuleingangsphase' : gym ? '' : mode ? 'Für diese Schulart ist noch kein Klassenbereich freigegeben.' : 'Diese Auswahl ist nicht verfügbar. Bitte Schulart und Klasse wählen.';
  }
  function closeUnavailableContext() {
    contextEpoch++;
    activeSchoolType = null; activeGymMode = null; activeProfile = 'lea';
    availableTopics = []; topicById = new Map(); state = structuredClone(initial);
    document.body.dataset.profile = 'lea'; delete document.body.dataset.gymnasiumGrade;
    $('#school-type').value = ''; syncContextControls(null);
    $('#release-status').textContent = 'Für diese Auswahl ist noch kein geprüfter Lernbereich freigegeben.';
    $('#choose-grade-label').textContent = 'Auswahl nicht verfügbar';
    for (const id of ['print-surface','topic-list','subject-list','topic-tabs','work-content','adult-content','parent-source-list']) $('#' + id).replaceChildren();
    delete document.body.dataset.printMode;
    show('lea');
  }
  function commitContextControls() {
    const mode = adapterMode($('#school-choice').value, $('#grade-choice').value);
    if (mode === null) { closeUnavailableContext(); return; }
    selectSchoolType(mode);
  }
  function selectSchoolType(schoolType) {
    contextEpoch++;
    if (!supportedSchoolTypes.has(schoolType)) { closeUnavailableContext(); return; }
    const profile = schoolType === gsMode ? gsMode : schoolType === 'gymnasium' || schoolType === 'gymnasium-6' ? 'lotte' : 'lea';
    const nextGymMode = schoolType === gsMode ? gsMode : schoolType === 'gymnasium-6' ? 'gymnasium-6' : profile === 'lotte' ? 'gymnasium' : null;
    activeSchoolType = schoolType;
    activeProfile = profile;
    if (nextGymMode !== activeGymMode) {
      activeGymMode = nextGymMode;
      availableTopics = topicsForMode(activeGymMode);
      topicById = new Map(availableTopics.map(topic => [topic.id, topic]));
      state = load();
    }
    document.body.dataset.profile = profile;
    if (isGs() || profile === 'lea') delete document.body.dataset.gymnasiumGrade;
    else document.body.dataset.gymnasiumGrade = activeGymMode === 'gymnasium-6' ? '6' : '7';
    document.body.dataset.learningContext = isGs() ? gsMode : activeGymMode || 'unavailable';
    $('#school-type').value = schoolType;
    syncContextControls(schoolType);
    $('#release-status').textContent = profile === 'lea'
      ? 'Für diese Schulart sind noch keine eigens abgeglichenen Aufgaben freigegeben.'
      : preview ? 'Interner Prüfmodus · diese Ansicht kann ungeprüfte Aufgaben enthalten.'
        : availableTopics.length ? `${availableTopics.length} intern geprüfte Übungsthemen verfügbar · Die Jahresabdeckung ist noch im Aufbau.`
          : 'Für Gymnasium Klasse 6 sind noch keine eigens geprüften Aufgaben freigegeben.';
    $('#choose-grade-label').textContent = isGs() ? 'Grundschule · Klasse 1 · 2026/27' : `Gymnasium · Klasse ${activeGymMode === 'gymnasium-6' ? '6' : '7'}`;
    $('#choose-description').textContent = activeGymMode === 'gymnasium-6'
      ? 'Hier erscheinen nur ausdrücklich für Gymnasium Klasse 6 geprüfte und freigegebene Themen.'
      : preview ? 'Interner Prüfmodus: Zusätzlich sind gesperrte Entwürfe zur Technik- und Fachprüfung sichtbar.'
        : availableTopics.length ? 'Wähle ein Thema aus eurem Unterricht oder eines, das du zusätzlich üben möchtest. Bei jedem Thema steht, für welchen Jahrgang es gedacht ist und worauf es sich stützt.'
          : 'Intern geprüfte Übungsmodule werden hier nach Prüfung auswählbar.';
    $('#backup-intro').textContent = `Diese Sicherung gehört zum Gymnasium Klasse ${activeGymMode === 'gymnasium-6' ? '6' : '7'} dieses Browsers. Antworten werden hier im Browserprofil gespeichert; beim Download entsteht zusätzlich eine private Datei mit allen Antworten. Andere Personen mit demselben Browserprofil oder Zugriff auf die Datei können sie sehen. Beim Löschen der Websitedaten kann der Browserstand verloren gehen. Du kannst die Datei später bewusst auf einem anderen Gerät im passenden Jahrgang importieren. Der Import ersetzt nur den Stand dieses Jahrgangs vollständig.`;
    $('#topic-stage-controls').hidden = isGs() || activeGymMode === 'gymnasium-6';
    $('#topic-stage-filter').value = isGs() || activeGymMode === 'gymnasium-6' ? 'all' : 'grade7-and-flex';
    if (isGs()) {
      $('#release-status').textContent = 'Grundschule · Klasse 1 · 2026/27 · ein Materialweg';
      $('#choose-description').textContent = classificationLabel(gsContext.curriculumStatus, gsContext.localTeachingStatus) + '. Orientierung bis Ende Schuleingangsphase, keine vollständige Klasse-1-Jahresfolge.';
      $('#backup-intro').textContent = 'Diese Sicherung gehört nur zu Grundschule Klasse 1 im Schuljahr 2026/27. Sie enthält die Themenauswahl, keine Farbproben oder Antworten. Die Datei ersetzt nur diesen Kontext; andere Lernbereiche bleiben getrennt. Bitte privat aufbewahren.';
    }
    $('#topic-search-input').value = '';
    openGroupsBeforeFilter = null;
    $('#backup-status').textContent = '';
    updateFeedbackTopics();
    const url = new URL(window.location.href);
    url.searchParams.delete('profile');
    if (isGs()) { url.searchParams.set('school', 'grundschule'); url.searchParams.set('grade', '1'); url.searchParams.set('year', '2026-27'); }
    else { url.searchParams.delete('grade'); url.searchParams.delete('year'); if (schoolType !== 'gymnasium') url.searchParams.set('school', schoolType); else url.searchParams.delete('school'); }
    history.replaceState(null, '', url);
    $('#print-surface').replaceChildren();
    delete document.body.dataset.printMode;
    $('#topic-list').replaceChildren();
    $('#subject-list').replaceChildren();
    $('#topic-tabs').replaceChildren();
    $('#work-content').replaceChildren();
    $('#adult-content').replaceChildren();
    $('#parent-source-list').replaceChildren();
    show(profile === 'lea' ? 'lea' : 'home');
  }
  $('#school-type').addEventListener('change', event => selectSchoolType(event.target.value));
  $('#school-choice').addEventListener('change', () => {
    const school = $('#school-choice').value;
    const mode = school === 'grundschule' ? gsMode : school === 'gymnasium' ? activeGymMode === 'gymnasium-6' ? 'gymnasium-6' : 'gymnasium' : school;
    syncContextControls(mode); commitContextControls();
  });
  $('#grade-choice').addEventListener('change', commitContextControls);
  document.querySelectorAll('[data-school-type]').forEach(el => el.addEventListener('click', () => selectSchoolType(el.dataset.schoolType)));
  $('.source-jump').addEventListener('click', () => { $('.source-panel').open = true; $('#sources-heading').scrollIntoView({ block: 'start' }); });
  const adultJumpTargets = { sources: '#sources-heading', print: '#print-children', backup: '#backup-heading' };
  document.querySelectorAll('[data-adult-jump]').forEach(control => control.addEventListener('click', () => {
    const target = $(adultJumpTargets[control.dataset.adultJump]);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  }));

  function renderHome() {
    const selectedTopics = state.selected.map(id => topicById.get(id)).filter(Boolean);
    const guideActive = hasMaterialGuide(topicById.get(state.active));
    $('#feedback-from-home').hidden = isGs() || guideActive;
    $('#print-home-child strong').textContent = guideActive ? 'Meine Anleitung' : 'Mein Arbeitsblatt';
    $('#print-home-child span').textContent = guideActive ? 'Aktuelle Anleitung drucken →' : state.active
      ? 'Aktuelles Thema ohne Lösungen drucken →'
      : 'Thema wählen, dann Arbeitsblatt drucken →';
    const host = $('#home-topic-cards'); host.replaceChildren();
    $('#home-lead').textContent = selectedTopics.length
      ? `${selectedTopics.length} ${selectedTopics.length === 1 ? 'Thema' : 'Themen'} aus ${new Set(selectedTopics.map(topic => topic.subjectId)).size} ${new Set(selectedTopics.map(topic => topic.subjectId)).size === 1 ? 'Fach' : 'Fächern'} ausgewählt. Du kannst die Auswahl jederzeit ändern.`
      : activeGymMode === 'gymnasium-6' && availableTopics.length === 0
        ? 'Für Gymnasium Klasse 6 sind noch keine eigenen Themen freigegeben. Geprüfte Pakete erscheinen später hier.'
        : 'Wähle aus, was du heute üben möchtest. Themen aus mehreren Fächern passen in eine Lerneinheit.';
    if (selectedTopics.length === 0) {
      const empty = create('div', 'home-topic-empty');
      appendText(empty, 'h3', '', activeGymMode === 'gymnasium-6' && availableTopics.length === 0 ? 'Klasse-6-Themen in Vorbereitung' : 'Noch keine Themen ausgewählt');
      appendText(empty, 'p', '', activeGymMode === 'gymnasium-6' && availableTopics.length === 0
        ? 'Es werden nur eigens geprüfte Klasse-6-Pakete freigeschaltet.'
        : 'Öffne die Fachübersicht und stelle deine Lerneinheit selbst zusammen.');
      empty.append(button('Themen wählen →', () => show('choose'), 'secondary'));
      host.append(empty);
    }
    const heroAction = $('#home-view .hero [data-nav="choose"]');
    heroAction.classList.toggle('primary', selectedTopics.length === 0);
    heroAction.classList.toggle('secondary', selectedTopics.length > 0);
    heroAction.textContent = selectedTopics.length ? 'Auswahl anpassen →' : 'Themen auswählen →';
    for (const topic of selectedTopics) {
      const subject = subjectById.get(topic.subjectId);
      const answered = topic.tasks.filter(task => String(state.answers[task.id] || '').trim()).length;
      const card = create('article', 'home-topic-card'); card.dataset.subjectId = topic.subjectId;
      const top = create('div', 'home-topic-top');
      appendText(top, 'span', 'home-subject-mark', subject.name.slice(0, 1));
      appendText(top, 'strong', '', subject.name);
      appendText(top, 'span', 'home-topic-fraction', isMaterialOnly(topic) ? materialRouteLabel(topic) : topic.practiceBeforeLastTask ? `${answered}/${topic.tasks.length} Notizen` : `${answered}/${topic.tasks.length}`);
      card.append(top);
      if (!isMaterialOnly(topic)) {
      const bar = create('div', 'home-topic-bar');
      bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', `${subject.name}: ${topic.practiceBeforeLastTask ? 'ausgefüllte Notizfelder; zusätzliche Praxis separat prüfen' : 'beantwortete Aufgaben'}`);
      bar.setAttribute('aria-valuenow', String(answered)); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(topic.tasks.length));
      const fill = create('span'); fill.style.width = `${Math.round(answered / topic.tasks.length * 100)}%`; bar.append(fill); card.append(bar);
      }
      appendText(card, 'h3', '', topic.title);
      appendText(card, 'p', 'home-topic-level', levelLabel(topic));
      appendText(card, 'p', 'home-topic-teaser', `${hasMaterialGuide(topic) ? materialRouteLabel(topic) : isMaterialOnly(topic) ? (isMapMaterial(topic) ? 'Kartenarbeit · keine automatische Leistungsmessung' : 'Papiermaterial · keine automatische Leistungsmessung') : topic.practiceBeforeLastTask ? `${topic.tasks.length} Notizfelder und getrennte Praxis` : `${topic.tasks.length} Aufgabe${topic.tasks.length === 1 ? '' : 'n'}`} · ${topic.scope}`);
      card.append(button(answered ? 'Weiterlernen →' : 'Thema öffnen →', () => { if (activateTopic(topic.id)) show('work'); }, 'home-topic-open'));
      host.append(card);
    }
    const hasGuide = selectedTopics.some(hasMaterialGuide);
    const hasPaperMaterial = selectedTopics.some(topic => isMaterialOnly(topic) && !hasMaterialGuide(topic));
    const total = selectedTopics.reduce((sum, topic) => sum + topic.tasks.length, 0);
    const answeredTotal = selectedTopics.reduce((sum, topic) => sum + topic.tasks.filter(task => String(state.answers[task.id] || '').trim()).length, 0);
    $('#home-progress-count').textContent = total ? `${answeredTotal}/${total}` : '–';
    $('#home-progress-ring').querySelector('span').textContent = total ? 'Aufgaben beantwortet' : hasGuide ? 'Material ausgewählt' : hasPaperMaterial ? (selectedTopics.some(isMapMaterial) ? 'Material auswählen' : 'Papiermaterial') : 'Thema wählen';
    $('#home-progress-ring').style.setProperty('--progress', total ? `${Math.round(answeredTotal / total * 100)}%` : '0%');
    $('#home-progress-text').textContent = total
      ? `${total - answeredTotal} Aufgabe${total - answeredTotal === 1 ? '' : 'n'} in deiner Auswahl noch offen. Die Zahl zählt nur Textfelder; offene Texte prüfst du mit den Kriterien.${selectedTopics.some(topic => topic.practiceBeforeLastTask) ? ' Eine getrennte Praxisleistung wird hier nicht als erledigt gezählt oder automatisch bewertet.' : ''}${hasPaperMaterial ? (selectedTopics.some(isMapMaterial) ? ' Zusätzlich ist Material ohne Antwortfelder gewählt. Seine Nutzung wird nicht automatisch als Leistung gemessen.' : ' Zusätzlich ist Papiermaterial gewählt. Dessen Nutzung und Praxis werden nicht automatisch als Leistung gemessen.') : ''}`
      : hasGuide ? 'Material ist ausgewählt. Öffne das gewünschte Thema.'
      : hasPaperMaterial ? (selectedTopics.some(isMapMaterial) ? 'Material ohne Antwortfelder ist ausgewählt. Öffne das Thema. Keine automatische Leistungsmessung; die Auswahl belegt keine Durchführung.' : 'Papiermaterial ist ausgewählt. Öffne den Papier-/Praxisweg. Keine automatische Leistungsmessung; die Auswahl belegt keine Durchführung.')
      : activeGymMode === 'gymnasium-6' && availableTopics.length === 0
        ? 'Sobald ein Klasse-6-Thema freigegeben ist, erscheint hier dein Lernstand.'
        : 'Wähle zuerst ein Thema. Danach siehst du hier deine beantworteten Aufgaben.';
    if (hasGuide) $('#home-progress-text').textContent += ' Die Auswahl der Anleitung erfasst keine Durchführung.';
    const nextTopic = selectedTopics.find(topic => topic.tasks.some(task => !String(state.answers[task.id] || '').trim())) || selectedTopics[0];
    const nextTask = nextTopic?.tasks.find(task => !String(state.answers[task.id] || '').trim());
    let gatedPreview = null;
    if (nextTopic?.imageStory) {
      const first = nextTopic.tasks[0], second = nextTopic.tasks[1];
      const imagesShown = state.answers[`${first.id}-bilder-gezeigt`] === 'ja';
      const continuationShown = state.answers[`${second.id}-fortsetzung-gezeigt`] === 'ja';
      const updateShown = state.answers[`${first.id}-update-gezeigt`] === 'ja';
      const subjectName = subjectById.get(nextTopic.subjectId).name;
      if (!imagesShown && String(state.answers[first.id] || '').trim())
        gatedPreview = `${subjectName} · ${nextTopic.title}: Vermutung festhalten und Bildfolge beginnen.`;
      else if (imagesShown && !continuationShown)
        gatedPreview = `${subjectName} · ${nextTopic.title}: ${second.prompt}`;
      else if (continuationShown && !updateShown && !nextTopic.tasks.slice(2, -1).some(task => !String(state.answers[task.id] || '').trim()))
        gatedPreview = `${subjectName} · ${nextTopic.title}: Hauptaufgaben festhalten und freiwilligen Transfer öffnen.`;
    } else if (nextTopic?.stagedReading) {
      const first = nextTopic.tasks[0];
      const sourceShown = state.answers[`${first.id}-text-gezeigt`] === 'ja';
      const updateShown = state.answers[`${first.id}-update-gezeigt`] === 'ja';
      const subjectName = subjectById.get(nextTopic.subjectId).name;
      if (!sourceShown && String(state.answers[first.id] || '').trim())
        gatedPreview = `${subjectName} · ${nextTopic.title}: Vermutung festhalten und Lesetext öffnen.`;
      else if (sourceShown && !updateShown && nextTopic.tasks.slice(1, -1).every(task => nextTopic.stagedReading.optionalMainTaskIds?.includes(task.id) || String(state.answers[task.id] || '').trim()))
        gatedPreview = `${subjectName} · ${nextTopic.title}: Hauptantworten festhalten und freiwillige Änderung öffnen.`;
    } else if (nextTopic?.stagedUpdate) {
      const updateShown = state.answers[stagedUpdateMarker(nextTopic)] === 'ja';
      const mainComplete = nextTopic.tasks.slice(0, -1).every(task => String(state.answers[task.id] || '').trim());
      if (!updateShown && mainComplete)
        gatedPreview = `${subjectById.get(nextTopic.subjectId).name} · ${nextTopic.title}: Hauptantworten festhalten und freiwillige Änderung öffnen.`;
    }
    $('#home-next-text').textContent = gatedPreview || (!nextTopic
      ? activeGymMode === 'gymnasium-6' && availableTopics.length === 0
        ? 'Noch kein Klasse-6-Thema freigegeben.'
        : 'Nach deiner Themenwahl erscheint hier eine Aufgabe aus deiner eigenen Auswahl.'
      : hasMaterialGuide(nextTopic) ? `${nextTopic.title}: Anleitung öffnen.`
      : isMaterialOnly(nextTopic) ? (nextTopic.id === 'en-r-m3-strategiezyklus' && isPaperAccessOnly(nextTopic) ? `${nextTopic.title}: Schriftliche Blätter öffnen. Deine Bearbeitung wird hier nicht als erledigt erfasst.` : isMapMaterial(nextTopic) ? `${nextTopic.title}: Karten öffnen. Deine Kartenarbeit wird hier nicht als erledigt erfasst.` : `${nextTopic.title}: Papiermaterial öffnen. Vorlesen und Praxis werden hier nicht als erledigt erfasst.`)
      : nextTask
        ? `${subjectById.get(nextTopic.subjectId).name} · ${nextTopic.title}: ${nextTask.prompt}`
        : `Alle gewählten Textfelder haben eine Antwort. Vergleiche offene Antworten mit den Kriterien oder wähle weitere Themen.${selectedTopics.some(topic => topic.practiceBeforeLastTask) ? ' Eine getrennte Praxisleistung ist dadurch noch nicht nachgewiesen.' : ''}${hasPaperMaterial ? (selectedTopics.some(isMapMaterial) ? ' Die zusätzliche Materialarbeit ist damit nicht als durchgeführt nachgewiesen.' : ' Das zusätzlich gewählte Papiermaterial und seine Praxis sind damit nicht als durchgeführt nachgewiesen.') : ''}`);
    $('#home-next-button').textContent = selectedTopics.length ? 'Zum Lernen →' : 'Themen wählen →';
    $('#home-next-button').hidden = selectedTopics.length === 0;
    $('#home-next-button').classList.toggle('primary', false);
    $('#home-next-button').classList.toggle('secondary', true);
    $('#home-progress-button').hidden = selectedTopics.length === 0;
    $('#home-next-button').onclick = () => {
      if (!nextTopic) { show('choose'); return; }
      if (activateTopic(nextTopic.id)) show('work');
    };
  }
  $('#home-progress-button').addEventListener('click', () => show('work'));

  let openGroupsBeforeFilter = null;
  function applyTopicSearch() {
    const query = $('#topic-search-input').value.trim().toLocaleLowerCase('de');
    const stage = $('#topic-stage-filter').value;
    const filtering = !!query || stage !== 'all';
    const groups = [...document.querySelectorAll('#topic-list .subject-group')];
    if (filtering && openGroupsBeforeFilter === null) openGroupsBeforeFilter = new Map(groups.map(group => [group.dataset.subjectId, group.open]));
    let matches = 0;
    for (const group of groups) {
      const subject = subjectById.get(group.dataset.subjectId);
      let groupMatches = 0;
      for (const card of group.querySelectorAll('.topic-card')) {
        const topic = topicById.get(card.querySelector('input').value);
        const haystack = [subject.name, topic.title, topic.scope, levelLabel(topic)].join(' ').toLocaleLowerCase('de');
        card.hidden = (!!query && !haystack.includes(query)) || !matchesStage(topic, stage);
        if (!card.hidden) groupMatches++;
      }
      group.hidden = filtering && groupMatches === 0;
      if (filtering && groupMatches && (query || stage !== 'grade7-and-flex')) group.open = true;
      matches += groupMatches;
    }
    if (!filtering && openGroupsBeforeFilter !== null) {
      for (const group of groups) group.open = openGroupsBeforeFilter.get(group.dataset.subjectId) || false;
      openGroupsBeforeFilter = null;
    }
    $('#topic-search-clear').disabled = !query;
    $('#topic-search-status').textContent = filtering
      ? `${matches} von ${availableTopics.length} Themen gefunden. Deine Auswahl bleibt erhalten.`
      : `${availableTopics.length} Themen in ${groups.filter(group => group.querySelector('.topic-card')).length} Fächern verfügbar.`;
    const stageNote = $('#topic-stage-note');
    stageNote.hidden = stage !== 'grade7-and-flex';
    if (!stageNote.hidden) stageNote.textContent = 'Hier siehst du Themen mit Klasse-7-Bezug und Übungen zu Zielen der Klassen 7/8. Wir wissen nicht, welche davon ihr gerade im Unterricht habt. Weitere Themen findest du unter „Alle Angebote“.';
  }
  $('#topic-search-input').addEventListener('input', applyTopicSearch);
  $('#topic-stage-filter').addEventListener('change', applyTopicSearch);
  $('#topic-search-clear').addEventListener('click', () => { $('#topic-search-input').value = ''; applyTopicSearch(); $('#topic-search-input').focus(); });
  function renderChoose() {
    const host = $('#topic-list'); host.replaceChildren();
    if (availableTopics.length === 0) appendText(host, 'p', 'empty-state', activeGymMode === 'gymnasium-6'
      ? 'Für Gymnasium Klasse 6 ist noch kein eigenes Thema freigegeben.'
      : 'Noch keine intern geprüften Themen. Der Jahreskatalog wird geprüft.');
    const orderedSubjects = visibleSubjects().sort((a, b) => {
      const countA = availableTopics.filter(topic => topic.subjectId === a.id).length;
      const countB = availableTopics.filter(topic => topic.subjectId === b.id).length;
      return Number(countB > 0) - Number(countA > 0) || a.name.localeCompare(b.name, 'de');
    });
    for (const subject of orderedSubjects) {
      const topics = availableTopics.filter(topic => topic.subjectId === subject.id);
      const group = create('details', 'subject-group'); group.dataset.subjectId = subject.id;
      group.open = topics.some(topic => state.selected.includes(topic.id));
      const summary = create('summary', 'subject-group-heading');
      appendText(summary, 'strong', '', subject.name);
      appendText(summary, 'span', 'subject-group-count', '');
      group.append(summary);
      if (topics.length === 0) appendText(group, 'p', 'subject-group-empty', activeGymMode === 'gymnasium-6'
        ? 'Für Gymnasium Klasse 6 ist hier noch kein eigenes Thema freigegeben.'
        : subject.availabilityReason || 'Noch keine geprüften Aufgaben für dieses Fach.');
      else {
        const grid = create('div', 'topic-grid');
        for (const topic of topics) {
          const card = create('div', 'topic-card');
          const choice = create('label', 'topic-card-choice');
          const checkbox = create('input'); checkbox.type = 'checkbox'; checkbox.value = topic.id; checkbox.checked = state.selected.includes(topic.id);
          checkbox.addEventListener('change', () => {
            if (isGs()) {
              const selected = checkbox.checked ? [...state.selected, topic.id] : state.selected.filter(id => id !== topic.id);
              const next = { ...state, selected, active: selected.includes(state.active) ? state.active : selected[0] || null };
              if (!commitGsState(next)) { checkbox.checked = state.selected.includes(topic.id); return; }
              updateSelection(); return;
            }
            state.selected = checkbox.checked ? [...state.selected, topic.id] : state.selected.filter(id => id !== topic.id);
            if (!state.selected.includes(state.active)) state.active = state.selected[0] || null;
            save(); updateSelection();
          });
          choice.append(checkbox);
          const body = create('span', 'topic-card-body');
          appendText(body, 'strong', '', topic.title);
          appendText(body, 'span', 'level-tag', levelLabel(topic));
          appendText(body, 'span', 'topic-review-status', topic.released ? 'Intern geprüft' : 'Nur Prüfmodus · noch nicht freigegeben');
          appendText(body, 'span', 'muted topic-short-reason', isMaterialOnly(topic) ? `${materialRouteLabel(topic)} · ${topic.scope}` : topic.scope);
          choice.append(body); card.append(choice);
          const detail = create('details', 'topic-card-details');
          appendText(detail, 'summary', '', 'Begründung und Voraussetzung');
          appendText(detail, 'p', '', topic.scope);
          if (topic.prerequisite) appendText(detail, 'p', '', topic.prerequisite);
          card.append(detail); grid.append(card);
        }
        group.append(grid);
      }
      host.append(group);
    }
    const list = $('#subject-list'); list.replaceChildren();
    for (const subject of visibleSubjects()) {
      const row = create('div', 'subject-row');
      appendText(row, 'strong', '', subject.name);
      appendText(row, 'span', '', activeGymMode === 'gymnasium-6'
        ? 'Klasse-6-Quellenstand und Jahrgangsbezug stehen beim jeweils freigegebenen Thema.'
        : `Lehrplanstand ${subject.plan} · Bezug ${subject.scope}`);
      appendText(row, 'span', '', `${availableTopics.filter(topic => topic.subjectId === subject.id).length} auswählbare Module · ${availableTopics.filter(topic => topic.subjectId === subject.id && topic.released).length} intern geprüft`);
      list.append(row);
    }
    updateSelection();
    applyTopicSearch();
  }
  function updateSelection() {
    $('#selection-summary').textContent = state.selected.length === 0 ? 'Noch kein Thema ausgewählt.' : `${state.selected.length} ${state.selected.length === 1 ? 'Thema' : 'Themen'} ausgewählt`;
    const parts = [];
    for (const subject of [...catalog.subjects].sort((a, b) => a.name.localeCompare(b.name, 'de'))) {
      const count = state.selected.filter(id => topicById.get(id)?.subjectId === subject.id).length;
      if (count) parts.push(`${subject.name}: ${count}`);
    }
    $('#selection-by-subject').textContent = parts.join(' · ');
    const route = $('#selected-route-list'); route.replaceChildren();
    for (const id of state.selected) {
      const topic = topicById.get(id);
      if (!topic) continue;
      const item = create('li', 'selected-route-item');
      appendText(item, 'strong', '', subjectById.get(topic.subjectId)?.name || topic.subjectId);
      appendText(item, 'span', '', isMaterialOnly(topic) ? `${topic.title} · ${materialRouteLabel(topic)}` : topic.title);
      route.append(item);
    }
    for (const group of document.querySelectorAll('.subject-group')) {
      const subject = subjectById.get(group.dataset.subjectId);
      const total = availableTopics.filter(topic => topic.subjectId === subject.id).length;
      const chosen = state.selected.filter(id => topicById.get(id)?.subjectId === subject.id).length;
      group.querySelector('.subject-group-count').textContent = total
        ? `${total} ${total === 1 ? 'Thema' : 'Themen'} · ${chosen} gewählt`
        : subject.availabilityLabel || 'Noch keine geprüften Aufgaben';
    }
    $('#start-learning').disabled = state.selected.length === 0;
    $('#choose-view').classList.toggle('has-selection', state.selected.length > 0);
  }
  $('#start-learning').addEventListener('click', () => { if (activateTopic(state.active || state.selected[0])) show('work'); });
  $('#switch-topic').addEventListener('click', () => {
    const expanded = $('#switch-topic').getAttribute('aria-expanded') === 'true';
    $('#switch-topic').setAttribute('aria-expanded', String(!expanded));
    $('#switch-topic').textContent = `Thema wechseln · ${state.selected.length} Themen ausgewählt ${expanded ? '▾' : '▴'}`;
    $('#topic-tabs').classList.toggle('open', !expanded);
  });

  function taskResult(task, value) {
    if (!value || !String(value).trim()) return { status: 'empty', label: 'Noch nicht beantwortet.' };
    if (task.unscoredNote) return { status: 'manual', label: 'Notiz festgehalten. Keine automatische Bewertung und kein Nachweis einer Praxisleistung.' };
    if (task.kind === 'reflection') return { status: 'manual', label: task.manualBookReview ? 'Offene Buchantwort: Die App kennt deine Ausgabe nicht und kann den Inhalt nicht bewerten. Prüfe die Stellen im Buch mit einer erwachsenen Person.' : task.adultOnlySolution ? 'Offene Antwort: Besprecht die Sachlösung nach deiner eigenen Bearbeitung im Erwachsenenbereich. Keine automatische Bewertung.' : 'Offene Antwort: Vergleiche mit Musterlösung und Kriterien. Keine automatische Bewertung.' };
    if (task.kind === 'decimal') {
      const normalized = String(value).trim().replace(/\u2212/g, '-').replace(',', '.');
      if (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(normalized)) return { status: 'invalid', label: 'Bitte einen Eurobetrag mit höchstens zwei Nachkommastellen eingeben.' };
      return Math.abs(Number(normalized) - task.correct) < 1e-9
        ? { status: 'correct', label: 'Richtig.' }
        : { status: 'wrong', label: `Noch nicht richtig. Richtige Lösung: ${task.correctLabel}.` };
    }
    if (task.kind === 'integer') {
      const normalized = String(value).trim().replace(/\u2212/g, '-');
      if (!/^[+-]?\d+$/.test(normalized)) return { status: 'invalid', label: 'Bitte eine ganze Zahl eingeben; diese Eingabe kann nicht sicher geprüft werden.' };
      return Number(normalized) === task.correct
        ? { status: 'correct', label: 'Richtig.' }
        : { status: 'wrong', label: `Noch nicht richtig. Richtige Lösung: ${task.correct}.` };
    }
    return value === task.correct
      ? { status: 'correct', label: 'Richtig.' }
      : { status: 'wrong', label: `Noch nicht richtig. Richtige Lösung: ${task.correct}.` };
  }

  function renderWork() {
    stopLanguageAudio();
    const empty = state.selected.length === 0;
    $('#work-empty').hidden = !empty; $('#work-layout').hidden = empty;
    const guideActive = hasMaterialGuide(topicById.get(state.active || state.selected[0]));
    const storageIntro = $('#work-view .section-heading p:not(.eyebrow)');
    $('#feedback-from-work').hidden = isGs() || guideActive;
    $('.work-tools-jump').textContent = guideActive ? 'Werkzeuge und Druck ↓' : 'Arbeitsblatt & Rückmeldung ↓';
    if (empty) {
      if (storageIntro?.firstChild?.textContent === 'Die App speichert nur deine Themenauswahl. ')
        storageIntro.firstChild.textContent = 'Antworten werden in diesem Browser gespeichert. ';
      return;
    }
    state.active ||= state.selected[0];
    const tabs = $('#topic-tabs'); tabs.replaceChildren();
    const route = $('.work-route');
    route.querySelector('.route-heading')?.remove();
    route.prepend(create('p', 'route-heading', 'Deine Lernroute'));
    for (const id of state.selected) {
      const topic = topicById.get(id);
      const tab = button('', () => { if (activateTopic(id)) renderWork(); });
      const answered = topic.tasks.filter(task => String(state.answers[task.id] || '').trim()).length;
      appendText(tab, 'strong', '', subjectById.get(topic.subjectId).name);
      appendText(tab, 'span', '', topic.title);
      appendText(tab, 'small', '', isMaterialOnly(topic) ? materialRouteLabel(topic) : topic.practiceBeforeLastTask
        ? `${answered} von ${topic.tasks.length} Notizfeldern · Praxis separat`
        : `${answered} von ${topic.tasks.length} beantwortet`);
      tab.dataset.topicId = id;
      tab.className = 'topic-tab'; tab.setAttribute('aria-current', id === state.active ? 'true' : 'false'); tabs.append(tab);
    }
    $('#switch-topic').hidden = state.selected.length < 2;
    $('#switch-topic').setAttribute('aria-expanded', 'false');
    $('#switch-topic').textContent = `Thema wechseln · ${state.selected.length} Themen ausgewählt ▾`;
    tabs.classList.remove('open');
    const topic = topicById.get(state.active); const host = $('#work-content'); host.replaceChildren();
    const intro = create('div', 'work-intro');
    appendText(intro, 'p', 'eyebrow', subjectById.get(topic.subjectId).name);
    appendText(intro, 'h2', '', topic.title);
    appendText(intro, 'p', 'level-tag', levelLabel(topic));
    if (guideActive) {
      $('#print-current-child').textContent = 'Anleitung drucken';
      $('#work-actions > p').textContent = 'Du kannst die Anleitung auch auf Papier lesen.';
      if (storageIntro?.firstChild) storageIntro.firstChild.textContent = 'Die App speichert nur deine Themenauswahl. ';
      appendText(intro, 'p', 'muted', topic.scope);
      appendMaterialGuide(intro, topic, 'child');
      host.append(intro);
      return;
    }
    $('#print-current-child').textContent = isMaterialOnly(topic) ? 'Materialübersicht drucken' : "Dieses Arbeitsblatt drucken";
    const materialPrintNote = isMaterialOnly(topic) && typeof topic.practice?.childHandoutsPrintNote === 'string'
      ? topic.practice.childHandoutsPrintNote.trim() : '';
    $('#work-actions > p').textContent = isMaterialOnly(topic)
      ? (materialPrintNote || 'Diese Übersicht ersetzt nicht die getrennten Papierkarten. Öffne diese im Erwachsenenbereich und drucke sie separat; verdeckte und spätere Blätter bleiben unter Kontrolle einer erwachsenen Person.')
      : "Das Arbeitsblatt enthält keine Lösungen. Schreibe deine Rückmeldung selbst im Lernatlas. Antworten aus diesem Arbeitsblatt werden nicht automatisch zu deiner Rückmeldung hinzugefügt.";
    if (storageIntro?.firstChild) storageIntro.firstChild.textContent = isMaterialOnly(topic)
      ? (isMapMaterial(topic) ? 'Diese Kartenarbeit speichert keine Antworten oder Durchführung. ' : 'Dieser Papier-/Praxisweg speichert keine Antworten oder Durchführung. ')
      : 'Antworten werden in diesem Browser gespeichert. ';
    if (mbiYearNote(topic)) appendText(intro, 'p', 'muted', mbiYearNote(topic));
    if (!isMaterialOnly(topic) && topic.introduction.length + (topic.passage?.length || 0) > 550) {
      intro.append(button('Zu Aufgabe 1 ↓', () => {
        const heading = host.querySelector('.task-card h3');
        if (!heading) return;
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, 'work-jump-task'));
    }
    if (topic.prerequisite) appendText(intro, 'p', 'muted', topic.prerequisite);
    appendText(intro, 'p', '', topic.introduction);
    if (topic.passage) appendText(intro, 'blockquote', 'reading-passage', topic.passage);
    if (topic.sourceCards) appendSourceCards(intro, topic.sourceCards, false, topic.cardsHeading);
    appendLanguageClips(intro, topic, 'initial');
    if (topic.tasks.some(task => task.helpAfterAttempt)) appendText(intro, 'p', 'learning-step-note', 'Erst selbst antworten und „Antwort prüfen“ wählen. Danach kannst du die freiwillige Hilfe öffnen.');
    if (topic.stagedReading) appendText(intro, 'p', 'muted', `Zuerst nur der Titel: ${topic.stagedReading.title}. Der Lesetext erscheint nach deiner ersten Vermutung.`);
    if (topic.stagedPrompt) appendText(intro, 'p', 'muted', 'Schreibe zuerst deine eigene Vermutung auf. Der kurze Kontext erscheint erst, wenn du sie festgehalten hast.');
    if (topic.diagram && !topic.diagram.afterFirstTask) {
      const figure = create('figure', 'learning-diagram');
      const img = create('img'); img.src = topic.diagram.path; img.alt = topic.diagram.alt;
      figure.append(img); appendText(figure, 'figcaption', '', topic.diagram.caption);
      intro.append(figure);
      if (topic.diagram.textAlternative) {
        const details = create('details', 'image-textway');
        appendText(details, 'summary', '', 'Bildbeschreibung als Text öffnen');
        appendText(details, 'p', '', topic.diagram.textAlternative);
        intro.append(details);
      }
    }
    if (topic.imageStory) {
      const firstImage = topic.imageStory.images[0];
      const figure = create('figure', 'image-story-figure');
      const img = create('img'); img.src = firstImage.path; img.alt = firstImage.alt;
      figure.append(img); appendText(figure, 'figcaption', '', firstImage.caption);
      intro.append(figure);
    }
    if (topic.lab) {
      const lab = create('section', 'lab-card');
      appendText(lab, 'h3', '', topic.lab.title);
      appendText(lab, 'p', '', topic.lab.description);
      const link = create('a', 'lab-open', `${topic.lab.title} in neuem Tab öffnen ↗`);
      link.href = topic.lab.path; link.target = '_blank'; link.rel = 'noopener noreferrer';
      lab.append(link); intro.append(lab);
    }
    if (topic.audio) {
      const audioCard = create('section', 'audio-card');
      appendText(audioCard, 'h3', '', topic.audio.title);
      appendText(audioCard, 'p', '', topic.audio.childNote);
      const player = create('audio');
      player.controls = true; player.preload = 'metadata'; player.src = topic.audio.path;
      player.setAttribute('aria-label', topic.audio.title);
      audioCard.append(player);
      appendText(audioCard, 'p', 'muted', 'Falls der Ton nicht startet, ist die Aufgabe als Hörverstehen nicht beurteilbar.');
      intro.append(audioCard);
    }
    if (topic.liveReading) {
      const listeningCard = create('section', 'live-reading-card');
      appendText(listeningCard, 'h3', '', topic.liveReading.title);
      appendText(listeningCard, 'p', '', topic.liveReading.childNote);
      intro.append(listeningCard);
    }
    if (topic.reading) {
      const readingCard = create('section', 'reading-card');
      appendText(readingCard, 'h3', '', topic.reading.title);
      appendText(readingCard, 'p', '', topic.reading.childNote);
      const link = create('a', 'reading-open', `${topic.reading.linkLabel} ↗`);
      link.href = topic.reading.publicUrl; link.target = '_blank'; link.rel = 'noopener noreferrer';
      readingCard.append(link); intro.append(readingCard);
    }
    host.append(intro);
    if (topic.imageStory) {
      const story = topic.imageStory;
      const first = topic.tasks[0], second = topic.tasks[1];
      const imagesMarker = `${first.id}-bilder-gezeigt`;
      const continuationMarker = `${second.id}-fortsetzung-gezeigt`;
      const updateMarker = `${first.id}-update-gezeigt`;
      const imagesShown = state.answers[imagesMarker] === 'ja';
      const continuationShown = state.answers[continuationMarker] === 'ja';
      const updateShown = state.answers[updateMarker] === 'ja';
      const firstCard = renderTask(topic, first, 0);
      const firstInput = firstCard.querySelector('textarea');
      if (imagesShown && firstInput) firstInput.readOnly = true;
      host.append(firstCard);
      const showImages = button('Vermutung festhalten und Bildfolge beginnen', event => {
        if (!String(state.answers[first.id] || '').trim()) return;
        if (!commitPhaseMarker(imagesMarker, event.currentTarget)) return;
        if (firstInput) firstInput.readOnly = true;
        showImages.hidden = true; presentation.hidden = false; secondCard.hidden = false; showContinuation.hidden = false;
        presentation.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, 'check-button');
      showImages.disabled = !String(state.answers[first.id] || '').trim(); showImages.hidden = imagesShown;
      firstInput?.addEventListener('input', () => { showImages.disabled = !firstInput.value.trim(); });
      host.append(showImages);
      const presentation = create('section', 'image-story-card');
      presentation.hidden = !imagesShown;
      appendText(presentation, 'h3', '', 'Bildfolge für die erwachsene Vorführung');
      appendText(presentation, 'p', 'muted', 'Die erwachsene Person schaltet passend zu den vier Rollenbeiträgen weiter. Zuerst Bild 1, dann Bild 2 und danach Bild 3. Die App spielt keinen Ton ab.');
      const figure = create('figure', 'image-story-figure');
      const picture = create('img');
      const caption = create('figcaption');
      figure.append(picture, caption); presentation.append(figure);
      let imageIndex = 0;
      const showImage = () => {
        const image = story.images[imageIndex];
        picture.src = image.path; picture.alt = image.alt; caption.textContent = image.caption;
        nextImage.textContent = imageIndex === story.images.length - 1 ? 'Bild 1 erneut zeigen' : `Bild ${imageIndex + 2} zeigen`;
      };
      const nextImage = button('', () => { imageIndex = (imageIndex + 1) % story.images.length; showImage(); }, 'check-button');
      showImage(); presentation.append(nextImage); host.append(presentation);
      const secondCard = renderTask(topic, second, 1);
      const secondInput = secondCard.querySelector('textarea');
      secondCard.hidden = !imagesShown;
      if (continuationShown && secondInput) secondInput.readOnly = true;
      host.append(secondCard);
      const continuation = create('div'); continuation.hidden = !continuationShown;
      for (let index = 2; index < topic.tasks.length - 1; index++) continuation.append(renderTask(topic, topic.tasks[index], index));
      const mainInputs = [...continuation.querySelectorAll('textarea')];
      if (updateShown) mainInputs.forEach(input => { input.readOnly = true; });
      const mainComplete = () => topic.tasks.slice(0, -1).every(task => String(state.answers[task.id] || '').trim());
      const showUpdate = button('Aufgaben 1–6 festhalten und Transfer zeigen', event => {
        if (!mainComplete()) return;
        if (!commitPhaseMarker(updateMarker, event.currentTarget)) return;
        mainInputs.forEach(input => { input.readOnly = true; });
        showUpdate.hidden = true; updateText.hidden = false; updateTask.hidden = false;
        updateText.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, 'check-button');
      showUpdate.disabled = !mainComplete(); showUpdate.hidden = updateShown;
      mainInputs.forEach(input => input.addEventListener('input', () => { showUpdate.disabled = !mainComplete(); }));
      continuation.append(showUpdate);
      const updateText = appendText(continuation, 'blockquote', 'reading-passage', topic.stagedUpdate.text);
      updateText.hidden = !updateShown;
      const updateTask = renderTask(topic, topic.tasks.at(-1), topic.tasks.length - 1);
      updateTask.hidden = !updateShown;
      continuation.append(updateTask);
      const showContinuation = button('Erste Hörantwort festhalten und Fortsetzung zeigen', event => {
        if (!String(state.answers[second.id] || '').trim()) return;
        if (!commitPhaseMarker(continuationMarker, event.currentTarget)) return;
        if (secondInput) secondInput.readOnly = true;
        showContinuation.hidden = true; continuation.hidden = false;
        continuation.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, 'check-button');
      showContinuation.disabled = !String(state.answers[second.id] || '').trim();
      showContinuation.hidden = !imagesShown || continuationShown;
      secondInput?.addEventListener('input', () => { showContinuation.disabled = !secondInput.value.trim(); });
      host.append(showContinuation, continuation);
    } else if (topic.firstTaskGate) {
      const first = topic.tasks[0];
      const firstMarker = `${first.id}-erste-stufe-gezeigt`;
      const transferMarker = `${first.id}-update-gezeigt`;
      const firstShown = state.answers[firstMarker] === 'ja';
      const transferShown = state.answers[transferMarker] === 'ja';
      const firstCard = renderTask(topic, first, 0);
      const firstInput = firstCard.querySelector('textarea');
      if (firstShown && firstInput) firstInput.readOnly = true;
      host.append(firstCard);
      const remaining = create('div'); remaining.hidden = !firstShown;
      if (topic.diagram?.afterFirstTask) {
        const figure = create('figure', 'learning-diagram');
        const img = create('img'); img.src = topic.diagram.path; img.alt = topic.diagram.alt;
        figure.append(img); appendText(figure, 'figcaption', '', topic.diagram.caption);
        remaining.append(figure);
      }
      for (let index = 1; index < topic.tasks.length - 1; index++) remaining.append(renderTask(topic, topic.tasks[index], index));
      const mainInputs = [...remaining.querySelectorAll('textarea')];
      if (transferShown) mainInputs.forEach(input => { input.readOnly = true; });
      const transferText = appendText(remaining, 'blockquote', 'reading-passage', topic.stagedUpdate.text);
      transferText.hidden = !transferShown;
      const transferAudio = appendLanguageClips(remaining, topic, 'afterMain');
      transferAudio.forEach(control => { control.hidden = !transferShown; });
      const transferTask = renderTask(topic, topic.tasks.at(-1), topic.tasks.length - 1);
      transferTask.hidden = !transferShown;
      remaining.append(transferTask);
      const mainComplete = () => topic.tasks.slice(0, -1).every(task => String(state.answers[task.id] || '').trim());
      const transferButton = button('Hauptantworten festhalten und Transfer zeigen', event => {
        if (!mainComplete()) return;
        if (!commitPhaseMarker(transferMarker, event.currentTarget)) return;
        mainInputs.forEach(input => { input.readOnly = true; });
        transferButton.hidden = true; transferText.hidden = false; transferTask.hidden = false;
        transferAudio.forEach(control => { control.hidden = false; });
        transferText.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, 'check-button');
      transferButton.disabled = !mainComplete(); transferButton.hidden = transferShown;
      mainInputs.forEach(input => input.addEventListener('input', () => { transferButton.disabled = !mainComplete(); }));
      remaining.insertBefore(transferButton, transferText);
      const firstButton = button(topic.firstTaskGate.unlockLabel, event => {
        if (!String(state.answers[first.id] || '').trim()) return;
        if (!commitPhaseMarker(firstMarker, event.currentTarget)) return;
        if (firstInput) firstInput.readOnly = true;
        firstButton.hidden = true; remaining.hidden = false;
        remaining.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, 'check-button');
      firstButton.disabled = !String(state.answers[first.id] || '').trim(); firstButton.hidden = firstShown;
      firstInput?.addEventListener('input', () => { firstButton.disabled = !firstInput.value.trim(); });
      host.append(firstButton, remaining);
    } else if (topic.stagedPrompt) {
      const first = topic.tasks[0];
      const marker = `${first.id}-kontext-gezeigt`;
      const shown = state.answers[marker] === 'ja';
      const firstCard = renderTask(topic, first, 0);
      const firstInput = firstCard.querySelector('textarea');
      if (shown && firstInput) firstInput.readOnly = true;
      host.append(firstCard);
      const showButton = button('Erste Vermutung festhalten und Kontext zeigen', event => {
        if (!String(state.answers[first.id] || '').trim()) return;
        if (!commitPhaseMarker(marker, event.currentTarget)) return;
        if (firstInput) firstInput.readOnly = true;
        showButton.hidden = true; contextText.hidden = false; remaining.hidden = false;
        contextAudio.forEach(control => { control.hidden = false; });
        contextText.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, 'check-button');
      showButton.disabled = !String(state.answers[first.id] || '').trim();
      showButton.hidden = shown;
      firstInput?.addEventListener('input', () => { showButton.disabled = !firstInput.value.trim(); });
      host.append(showButton);
      const contextText = appendText(host, 'blockquote', 'reading-passage', topic.stagedPrompt.text);
      contextText.hidden = !shown;
      const contextAudio = appendLanguageClips(host, topic, 'afterPrediction');
      contextAudio.forEach(control => { control.hidden = !shown; });
      const remaining = create('div'); remaining.hidden = !shown;
      for (let index = 1; index < topic.tasks.length; index++) remaining.append(renderTask(topic, topic.tasks[index], index));
      host.append(remaining);
    } else if (topic.stagedReading) {
      const reading = topic.stagedReading;
      const first = topic.tasks[0];
      const sourceMarker = `${first.id}-text-gezeigt`;
      const updateMarker = `${first.id}-update-gezeigt`;
      const sourceShown = state.answers[sourceMarker] === 'ja';
      const updateShown = state.answers[updateMarker] === 'ja';
      const predictionCard = renderTask(topic, first, 0);
      const predictionInput = predictionCard.querySelector('textarea');
      if (predictionInput && sourceShown) predictionInput.readOnly = true;
      host.append(predictionCard);
      const sourceButton = button('Lesetext nach meiner Vermutung zeigen', event => {
        if (!String(state.answers[first.id] || '').trim()) return;
        if (!commitPhaseMarker(sourceMarker, event.currentTarget)) return;
        if (predictionInput) predictionInput.readOnly = true;
        sourceButton.hidden = true; sourceText.hidden = false; if (sourcePlan) sourcePlan.hidden = false; mainTasks.hidden = false; updateButton.hidden = false;
        sourceAudio.forEach(control => { control.hidden = false; });
        sourceText.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, 'check-button');
      sourceButton.disabled = !String(state.answers[first.id] || '').trim();
      sourceButton.hidden = sourceShown;
      predictionInput?.addEventListener('input', () => { sourceButton.disabled = !predictionInput.value.trim(); });
      host.append(sourceButton);
      const sourceText = appendText(host, 'blockquote', 'reading-passage', reading.text);
      sourceText.hidden = !sourceShown;
      const sourceAudio = appendLanguageClips(host, topic, 'afterPrediction');
      sourceAudio.forEach(control => { control.hidden = !sourceShown; });
      let sourcePlan = null;
      if (reading.plan) {
        sourcePlan = create('figure', 'learning-diagram');
        const img = create('img'); img.src = reading.plan.path; img.alt = reading.plan.alt;
        sourcePlan.append(img); appendText(sourcePlan, 'figcaption', '', reading.plan.caption);
        sourcePlan.hidden = !sourceShown;
        host.append(sourcePlan);
      }
      const mainTasks = create('div'); mainTasks.hidden = !sourceShown;
      for (let index = 1; index < topic.tasks.length - 1; index++) mainTasks.append(renderTask(topic, topic.tasks[index], index));
      const mainInputs = [...mainTasks.querySelectorAll('textarea')];
      if (updateShown) mainInputs.forEach(input => { input.readOnly = true; });
      host.append(mainTasks);
      const mainComplete = () => topic.tasks.slice(1, -1).every(task => reading.optionalMainTaskIds?.includes(task.id) || String(state.answers[task.id] || '').trim());
      const updateButton = button('Hauptantworten festhalten und Änderung zeigen', event => {
        if (!mainComplete()) return;
        if (!commitPhaseMarker(updateMarker, event.currentTarget)) return;
        mainInputs.forEach(input => { input.readOnly = true; });
        updateButton.hidden = true; updateText.hidden = false; transferTask.hidden = false;
        updateAudio.forEach(control => { control.hidden = false; });
        updateText.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, 'check-button');
      updateButton.disabled = !mainComplete();
      updateButton.hidden = !sourceShown || updateShown;
      mainInputs.forEach(input => input.addEventListener('input', () => { updateButton.disabled = !mainComplete(); }));
      mainTasks.append(updateButton);
      const updateText = appendText(host, 'blockquote', 'reading-passage', reading.updateText);
      updateText.hidden = !updateShown;
      const updateAudio = appendLanguageClips(host, topic, 'afterMain');
      updateAudio.forEach(control => { control.hidden = !updateShown; });
      const transferTask = renderTask(topic, topic.tasks.at(-1), topic.tasks.length - 1);
      transferTask.hidden = !updateShown;
      host.append(transferTask);
    } else if (topic.stagedUpdate) {
      const mainTasks = create('div');
      const mainTaskCount = topic.stagedUpdate.mainTaskCount ?? topic.tasks.length - 1;
      for (let index = 0; index < mainTaskCount; index++) mainTasks.append(renderTask(topic, topic.tasks[index], index));
      const mainInputs = [...mainTasks.querySelectorAll('textarea')];
      const marker = stagedUpdateMarker(topic);
      const updateShown = state.answers[marker] === 'ja';
      if (updateShown) mainInputs.forEach(input => { input.readOnly = true; });
      host.append(mainTasks);
      if ((topic.practiceBeforeLastTask || placeMntHelpBeforeVariant(topic)) && topic.practice) host.append(renderPractice(topic, false));
      const mainComplete = () => topic.tasks.slice(0, mainTaskCount).every(task => String(state.answers[task.id] || '').trim());
      const feedbackGate = topic.stagedUpdate.feedbackBeforeUnlock ? create('label', 'feedback-before-update') : null;
      const feedbackCheck = feedbackGate ? create('input') : null;
      if (feedbackGate) {
        feedbackCheck.type = 'checkbox';
        feedbackCheck.disabled = !mainComplete();
        feedbackGate.append(feedbackCheck);
        appendText(feedbackGate, 'span', '', 'Ich habe meine Antworten mit einer erwachsenen Person besprochen und Rückmeldung erhalten. Die App kann das nicht selbst prüfen.');
        feedbackGate.hidden = updateShown;
        host.append(feedbackGate);
      }
      const readyForUpdate = () => mainComplete() && (!feedbackCheck || feedbackCheck.checked);
      const updateButton = button(topic.stagedUpdate.buttonLabel || `Hauptantworten festhalten und ${topic.stagedUpdate.kind === 'variant' ? 'Variante' : 'Korrektur'} zeigen`, event => {
        if (!readyForUpdate()) return;
        if (!commitPhaseMarker(marker, event.currentTarget)) return;
        mainInputs.forEach(input => { input.readOnly = true; });
        updateButton.hidden = true; if (feedbackGate) feedbackGate.hidden = true; updateText.hidden = false; if (updateFigure) updateFigure.hidden = false; transferTasks.hidden = false;
        updateAudio.forEach(control => { control.hidden = false; });
        const autoCheck = host.querySelector('.auto-check-card');
        if (autoCheck) autoCheck.hidden = false;
        updateText.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, 'check-button');
      updateButton.disabled = !readyForUpdate();
      updateButton.hidden = updateShown;
      mainInputs.forEach(input => input.addEventListener('input', () => {
        if (feedbackCheck) {
          feedbackCheck.checked = false;
          feedbackCheck.disabled = !mainComplete();
        }
        updateButton.disabled = !readyForUpdate();
      }));
      feedbackCheck?.addEventListener('change', () => { updateButton.disabled = !readyForUpdate(); });
      host.append(updateButton);
      const updateText = appendText(host, 'blockquote', 'reading-passage', topic.stagedUpdate.text);
      updateText.hidden = !updateShown;
      const updateAudio = appendLanguageClips(host, topic, 'afterMain');
      updateAudio.forEach(control => { control.hidden = !updateShown; });
      let updateFigure = null;
      if (topic.stagedUpdate.image) {
        const image = topic.stagedUpdate.image;
        updateFigure = create('div', 'staged-update-image');
        const figure = create('figure', 'learning-diagram');
        const img = create('img'); img.src = image.path; img.alt = image.alt;
        figure.append(img); appendText(figure, 'figcaption', '', image.caption);
        updateFigure.append(figure);
        if (image.textAlternative) {
          const details = create('details', 'image-textway');
          appendText(details, 'summary', '', 'Bildbeschreibung B als Text öffnen');
          appendText(details, 'p', '', image.textAlternative);
          updateFigure.append(details);
        }
        updateFigure.hidden = !updateShown;
        host.append(updateFigure);
      }
      const transferTasks = create('div');
      for (let index = mainTaskCount; index < topic.tasks.length; index++) transferTasks.append(renderTask(topic, topic.tasks[index], index));
      transferTasks.hidden = !updateShown;
      host.append(transferTasks);
    } else {
      for (const [index, task] of topic.tasks.entries()) {
        if (topic.practiceBeforeLastTask && index === topic.tasks.length - 1) host.append(renderPractice(topic, false));
        host.append(renderTask(topic, task, index));
      }
    }
    if (topic.practice && !topic.practiceBeforeLastTask && !placeMntHelpBeforeVariant(topic)) host.append(renderPractice(topic, false));
    if (topic.autoCheck) host.append(renderAutoCheck(topic));
    const storage = appendText(host, 'p', 'privacy-note', isMaterialOnly(topic) ? (isMapMaterial(topic) ? 'Hier wird nur deine Themenauswahl gespeichert. Deine Kartenwahl, Vergleiche und Erklärungen werden nicht gespeichert oder automatisch als erledigt markiert. Öffne beide Karten im Kartenbetrachter.' : isGs() && topic.id === 'ku-gs1-farbe-veraendern' ? 'Hier wird nur deine Themenauswahl gespeichert. Farbproben, Zeigen und Erzählen werden nicht gespeichert oder automatisch als erledigt markiert. Die Kinderkarte und die freiwillige Hilfe öffnest du getrennt im Browser. Bei Bedarf kannst du sie drucken.' : 'Hier wird nur deine Themenauswahl gespeichert. Papierantworten, Vorlesen und Gespräche werden nicht gespeichert oder automatisch als erledigt markiert. Die verlinkten PDFs öffnest und druckst du getrennt.') : 'Deine Antworten werden in diesem Browser gespeichert. Eine private Sicherungsdatei kannst du selbst herunterladen.'); storage.id = 'storage-status';
  }
  function renderAutoCheck(topic) {
    const check = topic.autoCheck;
    const section = create('section', 'work-intro auto-check-card');
    section.dataset.topicId = topic.id;
    section.hidden = autoCheckLocked(topic);
    appendText(section, 'p', 'eyebrow', 'Freiwilliger Mini-Check');
    appendText(section, 'h3', '', 'Eindeutige Antworten selbst prüfen');
    appendText(section, 'p', 'muted', 'Diese Auswahlfragen kann die App auf deinem Gerät prüfen. Das Ergebnis ist ein Übungsstand, keine Schulnote. Deine offenen Begründungen und die Kriterienpunkte beurteilt der Mini-Check nicht.');
    check.questions.forEach((question, index) => section.append(renderTask(topic, question, index, check.questions.length)));
    const result = create('p', 'task-result'); result.setAttribute('aria-live', 'polite');
    section.append(button('Mini-Check auswerten', () => {
      const outcomes = check.questions.map(question => taskResult(question, state.answers[question.id] || ''));
      const correct = outcomes.filter(outcome => outcome.status === 'correct').length;
      const open = outcomes.filter(outcome => outcome.status === 'empty').length;
      result.textContent = `${correct} von ${check.questions.length} Auswahlfragen richtig${open ? `; ${open} noch offen` : ''}. Du kannst Antworten ändern und erneut prüfen. Die offenen Schreibaufgaben werden hier nicht bewertet.`;
    }, 'check-button'));
    section.append(result);
    return section;
  }
  function autoCheckLocked(topic) {
    if (!topic.autoCheck?.afterMain) return false;
    if (topic.stagedUpdate) return state.answers[stagedUpdateMarker(topic)] !== 'ja';
    return topic.tasks.some(task => !String(state.answers[task.id] || '').trim());
  }
  function renderTask(topic, task, index, autoCheckTotal = 0) {
    const card = create('article', 'task-card'); card.dataset.taskId = task.id;
    appendText(card, 'span', 'task-count', autoCheckTotal ? `Mini-Check ${index + 1} von ${autoCheckTotal}` : topic.practiceBeforeLastTask
      ? `Notizfeld ${index + 1} von ${topic.tasks.length} · Praxis separat`
      : `Aufgabe ${index + 1} von ${topic.tasks.length}`);
    appendText(card, 'h3', '', task.prompt);
    appendLanguageClips(card, topic, `task:${task.id}`);
    if (task.draftReferenceTaskId) {
      card.dataset.referenceTaskId = task.draftReferenceTaskId;
      appendText(card, 'p', 'muted', 'Dein Entwurf aus B zum Vergleichen:');
      appendText(card, 'blockquote', 'draft-reference', state.answers[task.draftReferenceTaskId] || 'Schreibe zuerst deinen eigenen Entwurf in B.');
    }
    let input;
    if (task.kind === 'choice') {
      const group = create('div', 'choices');
      for (const option of task.options) {
        const label = create('label', 'choice');
        const radio = create('input'); radio.type = 'radio'; radio.name = task.id; radio.value = option;
        radio.checked = state.answers[task.id] === option;
        radio.addEventListener('change', () => { state.answers[task.id] = option; save(); result.replaceChildren(); });
        label.append(radio, create('span', '', option)); group.append(label);
      }
      input = group;
    } else if (task.kind === 'integer' || task.kind === 'decimal') {
      input = create('input', 'answer-input'); input.type = 'text'; input.inputMode = task.kind === 'decimal' ? 'decimal' : 'numeric'; input.autocomplete = 'off';
      input.setAttribute('aria-label', `Antwort auf Aufgabe ${index + 1}`);
      input.value = state.answers[task.id] || '';
      input.addEventListener('input', () => { state.answers[task.id] = input.value; save(); result.replaceChildren(); });
    } else {
      input = create('textarea', 'answer-input'); input.rows = Number.isInteger(task.inputRows) && task.inputRows >= 4 && task.inputRows <= 18 ? task.inputRows : 4; input.setAttribute('aria-label', /^en-form-b\d{2}$/.test(task.id) ? task.prompt : `Antwort auf Aufgabe ${index + 1}`);
      input.value = state.answers[task.id] || '';
      input.addEventListener('input', () => {
        state.answers[task.id] = input.value; save(); result.replaceChildren();
        document.querySelectorAll('.task-card[data-reference-task-id]').forEach(reference => {
          if (reference.dataset.referenceTaskId === task.id) {
            reference.querySelector('.draft-reference').textContent = input.value || 'Schreibe zuerst deinen eigenen Entwurf in B.';
          }
        });
      });
    }
    card.append(input);
    const result = create('div', 'task-result'); result.setAttribute('aria-live', 'polite');
    const helpAttemptKey = `${task.id}-hilfe-erstversuch`;
    const helpUsedKey = `${task.id}-hilfe-genutzt`;
    let helpButton = null;
    if (task.helpAfterAttempt) {
      const helpText = appendText(card, 'p', 'task-help', task.helpAfterAttempt);
      helpText.hidden = state.answers[helpUsedKey] !== 'ja';
      helpButton = button(task.helpButtonLabel || 'Hilfe nach Erstversuch öffnen', event => {
        if (state.answers[helpAttemptKey] !== 'ja') return;
        if (!commitPhaseMarker(helpUsedKey, event.currentTarget)) return;
        helpButton.hidden = true; helpText.hidden = false;
      }, 'check-button');
      helpButton.hidden = state.answers[helpAttemptKey] !== 'ja' || state.answers[helpUsedKey] === 'ja';
      card.append(helpButton);
    }
    card.append(button(task.unscoredNote ? 'Notiz festhalten' : task.manualBookReview ? 'Prüfweg ansehen' : 'Antwort prüfen', event => {
      const value = state.answers[task.id] || '';
      const outcome = taskResult(task, value);
      result.replaceChildren(); result.dataset.status = outcome.status;
      appendText(result, 'p', '', outcome.label);
      if (outcome.status !== 'empty' && outcome.status !== 'invalid') {
        if (task.helpAfterAttempt && state.answers[helpAttemptKey] !== 'ja') {
          if (!commitPhaseMarker(helpAttemptKey, event.currentTarget)) return;
          if (helpButton) helpButton.hidden = false;
        }
        const showSolution = () => {
          if (task.sample) appendText(result, 'p', 'sample-answer', `${task.manualBookReview ? 'Methodenbeispiel zu Heidi (kein Lösungsschlüssel für dein Buch)' : 'Musterlösung'}: ${task.sample}`);
          const steps = task.explanation || task.criteria || [];
          const ol = create('ol'); steps.forEach(step => appendText(ol, 'li', '', step)); result.append(ol);
        };
        if (topic.reading || task.manualBookReview) {
          appendText(result, 'p', 'muted', task.manualBookReview ? 'Prüfe erst deine eigenen Fundstellen. Das folgende Heidi-Beispiel bewertet dein Buch nicht und beweist keine Ganzlektüre.' : 'Prüfe zuerst, ob du eigene Kapitelbelege aus der vollständigen Lektüre notiert hast. Die App kann das Lesen nicht feststellen.');
          const reveal = button(task.manualBookReview ? 'Methodenbeispiel bewusst öffnen' : 'Musterlösung bewusst öffnen', () => { reveal.remove(); showSolution(); }, 'reveal-sample');
          result.append(reveal);
        } else if (task.adultOnlySolution || topic.stagedReading) {
          appendText(result, 'p', 'muted', task.unscoredNote ? 'Das ist ein unbewerteter Hinweis. Eine wirkliche Handlung kann nur in der passenden Praxis beobachtet werden.' : topic.stagedReading ? 'Die Musterlösung steht im Erwachsenenbereich. Vergleiche erst deine eigene Lektüre und schliesse die Hauptaufgaben ab.' : 'Die Sachlösung steht nur im Erwachsenenbereich. Besprecht sie nach deiner eigenen Bearbeitung; die App kann offene Antworten nicht selbst bewerten.');
        } else showSolution();
      }
    }, 'check-button'));
    card.append(result); return card;
  }

  const placeMntHelpBeforeVariant = topic => topic.id === 'mnt-gemisch-forschungsweg' && Boolean(topic.practice);

  function renderPractice(topic, adult) {
    const practice = topic.practice;
    const paperAccessOnly = isPaperAccessOnly(topic);
    const section = create('section', adult ? 'adult-practice' : 'practice-card');
    appendText(section, 'p', 'eyebrow', paperAccessOnly ? (adult ? 'Papiermaterial' : 'Zum Papiermaterial') : adult ? 'Nur bei echter Beobachtung' : 'Praxis ausserhalb des Textfelds');
    appendText(section, 'h3', '', practice.title);
    appendText(section, 'p', '', adult ? practice.adultNote : practice.childNote);
    if (adult) for (const paragraph of practice.adultGuide || []) appendText(section, 'p', '', paragraph);
    if (!(adult && paperAccessOnly)) {
      const list = create('ol');
      (adult ? practice.adultCriteria : practice.childSteps).forEach(step => appendText(list, 'li', '', step));
      section.append(list);
    }
    if (!adult) appendLanguageClips(section, topic, 'practice');
    if (adult && practice.adultSupplementalCriteria) {
      appendText(section, 'h4', '', practice.adultSupplementalTitle);
      appendText(section, 'p', '', practice.adultSupplementalNote);
      const supplemental = create('ol');
      practice.adultSupplementalCriteria.forEach(step => appendText(supplemental, 'li', '', step));
      section.append(supplemental);
    }
    if (!adult && practice.externalLinks) {
      appendText(section, 'p', 'muted', 'Externe Seiten öffnen erst nach deinem Klick. Der Lernatlas überträgt dabei keine Antworten.');
      for (const external of practice.externalLinks) {
        const link = create('a', 'lab-open');
        link.href = external.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = external.label;
        section.append(link);
      }
    }
    if (!adult && practice.childHandouts) {
      appendText(section, 'p', 'muted', practice.childHandoutsNote || 'Freiwillige Zusatzkarten enthalten keine Lösungen. Eine Sprechleistung zählt nur, wenn sie wirklich gehört wurde.');
      for (const handout of practice.childHandouts) {
        const link = create('a', 'lab-open');
        link.href = handout.path;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = handout.label;
        section.append(link);
      }
    }
    if (adult && practice.handouts) {
      appendText(section, 'p', 'muted', practice.handoutsNote || 'Getrennte Karten nur zur passenden Phase ausgeben; die Links enthalten keine Erwachsenenlösung.');
      for (const handout of practice.handouts) {
        const link = create('a', 'lab-open');
        link.href = handout.path;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = handout.label;
        section.append(link);
      }
    }
    if (adult && !paperAccessOnly) appendText(section, 'p', 'muted', practice.observationKind === 'private-reflection'
      ? 'Nur bei freiwilligem Gespräch und fairer Gelegenheit beobachten. Ohne Gespräch alle vier Kriterien nicht erhoben. Keine Namen, Themenwahl, Aussagen oder Stichwörter notieren; keine automatische Punktzahl oder Schulnote.'
      : practice.unscored === true
      ? 'Nur tatsächlich Beobachtetes eintragen. Keine Gelegenheit und nicht beobachtet unterscheiden. Diese Praxisliste vergibt keine zusätzlichen Punkte oder Schulnote; Aufgabenpunkte bleiben getrennt.'
      : practice.noTotal === true
      ? 'Nur nach fairer Gelegenheit je Kriterium beobachten. Ohne Gelegenheit: nicht erhoben statt 0. Keine Gesamtpunktzahl oder Schulnote ableiten.'
      : 'Pro Kriterium die tatsächlich beobachteten Punkte und Hilfen auf dem Lösungsblatt notieren. Ohne durchgeführte Beobachtung: nicht erhoben. Keine automatische Punktzahl.');
    return section;
  }

  function renderAdult() {
    const paperSelectionOnly = state.selected.length > 0 && state.selected.every(id => isMaterialOnly(topicById.get(id)));
    const guideInSelection = state.selected.some(id => hasMaterialGuide(topicById.get(id)));
    const onlyGuides = guideInSelection && state.selected.every(id => hasMaterialGuide(topicById.get(id)));
    const guideContext = onlyGuides || hasMaterialGuide(topicById.get(state.active));
    $('#print-adult').textContent = onlyGuides ? 'Begleitung drucken' : guideInSelection ? 'Erwachsenenmaterial drucken' : paperSelectionOnly ? 'Materialübersicht für Erwachsene drucken' : 'Lösungsblatt drucken';
    $('#print-children').textContent = onlyGuides ? 'Kinderanleitung drucken' : guideInSelection ? 'Kindermaterial drucken' : paperSelectionOnly ? 'Materialübersicht für Kinder drucken' : 'Kinder-Arbeitsblatt drucken';
    $('#adult-view .adult-actions [data-nav="feedback"]').hidden = guideContext;
    $('#adult-view .adult-jumps [data-nav="feedback"]').textContent = guideContext ? 'App-Kontakt' : 'Rückmeldung';
    renderSources();
    const host = $('#adult-content'); host.replaceChildren();
    if (state.selected.length === 0) { appendText(host, 'p', 'empty-state', 'Noch keine Themen gewählt.'); return; }
    for (const id of state.selected) {
      const topic = topicById.get(id); const section = create('section', 'adult-topic');
      appendText(section, 'p', 'eyebrow', hasMaterialGuide(topic) ? 'Begleitung' : subjectById.get(topic.subjectId).name);
      appendText(section, 'h2', '', topic.title);
      appendText(section, 'p', 'level-tag', levelLabel(topic));
      if (hasMaterialGuide(topic)) {
        appendText(section, 'p', 'muted', topic.scope);
        appendMaterialGuide(section, topic, 'adult');
        host.append(section);
        continue;
      }
      appendAdultLanguageSupport(section, topic);
      if (topic.diagram) {
        const figure = create('figure', 'learning-diagram');
        const img = create('img'); img.src = topic.diagram.path; img.alt = topic.diagram.alt;
        figure.append(img); appendText(figure, 'figcaption', '', topic.diagram.caption);
        section.append(figure);
        if (topic.diagram.textAlternative) appendText(section, 'p', 'muted', `Textzugang zu Bild A: ${topic.diagram.textAlternative}`);
      }
      if (topic.showSourceCardsInAdult === true && Array.isArray(topic.sourceCards) && topic.sourceCards.length > 0) {
        appendSourceCards(section, topic.sourceCards, false, topic.cardsHeading);
      }
      if (topic.stagedUpdate?.image) {
        const image = topic.stagedUpdate.image;
        const figure = create('figure', 'learning-diagram');
        const img = create('img'); img.src = image.path; img.alt = image.alt;
        figure.append(img); appendText(figure, 'figcaption', '', image.caption);
        section.append(figure);
        if (image.textAlternative) appendText(section, 'p', 'muted', `Textzugang zu Bild B: ${image.textAlternative}`);
      }
      if (topic.lab) appendText(section, 'p', 'muted', topic.lab.scoredInteraction === false ? `${topic.lab.title}: ${topic.lab.printNote}` : `${topic.lab.title}: Praktische Bedienung im neuen Tab nur nach tatsächlich beobachteten Schritten beurteilen. Geschriebene Antworten belegen die Klicks nicht automatisch.`);
      if (topic.audio) {
        appendText(section, 'p', 'muted', topic.audio.adultNote);
        appendText(section, 'h3', '', 'Transkript – erst nach der Hörbearbeitung zeigen');
        appendText(section, 'p', 'audio-transcript', topic.audio.transcript);
      }
      if (topic.liveReading) {
        appendText(section, 'p', 'muted', topic.liveReading.adultNote);
        appendText(section, 'h3', '', 'Vorlesetext – vor der Hörbearbeitung verdecken');
        appendText(section, 'p', 'live-reading-script', topic.liveReading.script);
      }
      if (topic.imageStory) {
        appendText(section, 'p', 'muted', topic.imageStory.adultNote);
        const gallery = create('div', 'image-story-adult-gallery');
        for (const image of topic.imageStory.images) {
          const figure = create('figure', 'image-story-figure');
          const img = create('img'); img.src = image.path; img.alt = image.alt;
          figure.append(img); appendText(figure, 'figcaption', '', image.caption);
          gallery.append(figure);
        }
        section.append(gallery);
      }
      if (topic.reading) appendText(section, 'p', 'muted', topic.reading.adultNote);
      for (const [index, task] of topic.tasks.entries()) {
        if ((topic.practiceBeforeLastTask || placeMntHelpBeforeVariant(topic)) && index === topic.tasks.length - 1) section.append(renderPractice(topic, true));
        const item = create('article', 'adult-task'); item.dataset.taskId = task.id;
        appendText(item, 'h3', '', topic.practiceBeforeLastTask ? task.prompt : `${index + 1}. ${task.prompt}`);
        const answer = state.answers[task.id];
        appendText(item, 'p', 'muted', `Eingabe im Kinderbereich: ${answer ? String(answer) : 'noch keine'}`);
        if (task.helpAfterAttempt) appendText(item, 'p', 'muted', `Hilfe nach Erstversuch: ${state.answers[`${task.id}-hilfe-genutzt`] === 'ja' ? 'genutzt' : 'nicht als genutzt vermerkt'}. Dieser Status ist keine automatische Leistungsbewertung.`);
        appendText(item, 'p', 'sample-answer', `${task.unscoredNote ? 'Hinweis ohne Bewertung' : task.manualBookReview ? 'Methodenbeispiel zu Heidi, kein Inhaltsschlüssel für dieses Buch' : 'Lösung'}: ${task.sample || task.correctLabel || task.correct}`);
        const steps = task.explanation || task.criteria || [];
        const ol = create('ol'); steps.forEach(step => appendText(ol, 'li', '', step)); item.append(ol);
        if (task.kind === 'reflection') appendText(item, 'p', 'muted', 'Offene Antwort: Kriterien gemeinsam prüfen; keine sichere automatische Note.');
        section.append(item);
      }
      if (topic.practice && !topic.practiceBeforeLastTask && !placeMntHelpBeforeVariant(topic)) section.append(renderPractice(topic, true));
      host.append(section);
    }
  }

  function renderVersionedEs6SourceCard(host, subject) {
    const card = create('article', 'source-card');
    appendText(card, 'h3', '', subject.name);
    appendText(card, 'p', 'source-status', 'Gymnasium Klasse 6: Quellenfassungen und Aufgabenherleitungen werden getrennt geführt. Die Spanischbelegung an der konkreten Schule bleibt offen.');
    const subjectTopics = availableTopics.filter(topic => topic.subjectId === subject.id && (topic.released || preview));
    const legacyEs6Ids = new Set(['es6-mochila-tres-frases', 'es6-nachricht-aendern']);
    const editionIdFor = topic => topic.releaseEvidence?.sourceEditionId ?? (legacyEs6Ids.has(topic.id) ? subject.legacySourceEditionId : null);
    const taskPackages = subjectTopics.filter(topic => !isMaterialOnly(topic) && !hasMaterialGuide(topic));
    const paperRoutes = subjectTopics.filter(isPaperAccessOnly);
    appendText(card, 'p', 'source-status', `${preview ? 'Vorschau einschliesslich Entwürfen: ' : ''}Aufgabenpakete mit Musterlösung: ${taskPackages.length}. Reine Papierzugänge ohne digitale Aufgaben: ${paperRoutes.length}. Diese Zahlen belegen keine Lehrplanabdeckung.`);
    for (const edition of subject.sourceEditions) {
      appendText(card, 'h4', '', edition.label);
      appendText(card, 'p', 'source-small', edition.note);
      const link = create('a', 'source-link', `${edition.label} öffnen ↗`);
      link.href = edition.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; card.append(link);
      if (edition.validityUrl) {
        const validity = create('a', 'source-link', 'Historische Gültigkeitsübersicht 2025/26 öffnen ↗');
        validity.href = edition.validityUrl; validity.target = '_blank'; validity.rel = 'noopener noreferrer'; card.append(validity);
      }
      const topics = subjectTopics.filter(topic => editionIdFor(topic) === edition.id);
      if (topics.length) {
        const detail = create('details', 'source-detail');
        appendText(detail, 'summary', '', 'Belegstellen zu dieser Quellenfassung');
        const list = create('ul');
        for (const topic of topics) {
          const evidence = topic.releaseEvidence;
          const kind = isPaperAccessOnly(topic) ? 'Papiermaterial' : isMaterialOnly(topic) ? 'Materialweg' : hasMaterialGuide(topic) ? 'Anleitung' : 'Aufgabenpaket';
          const checked = evidence.checkedAt || 'im historischen Eintrag nicht angegeben';
          appendText(list, 'li', '', `${topic.title} · ${kind} · ${levelLabel(topic)}. ${evidence.competencyRef} Geprüfter Quellen- und Materialstand: ${checked}.${topic.released ? '' : ' Material in Vorbereitung.'}`);
        }
        detail.append(list); card.append(detail);
      }
    }
    host.append(card);
  }

  function renderSources() {
    const host = $('#parent-source-list'); host.replaceChildren();
    const overview = 'https://www.schulportal-thueringen.de/web/guest/lehrplaene/gymnasium';
    const currentIds = new Set(['de', 'en', 'fr', 'ma', 'mbi', 'bi', 'ch', 'ph', 'sp']);
    for (const subject of visibleSubjects()) {
      if (isGs() && subject.id === 'ku-gs') {
        const card = create('article', 'source-card'); card.dataset.contextId = gsMode;
        appendText(card, 'h3', '', subject.name);
        appendText(card, 'p', 'source-status', 'Grundschule · Klasse 1 · 2026/27. ' + classificationLabel(gsContext.curriculumStatus, gsContext.localTeachingStatus));
        appendText(card, 'p', '', subject.scope);
        const sourceLink = create('a', 'source-link', 'Amtlichen Kunsterziehungs-Lehrplan 2026 öffnen ↗'); sourceLink.href = subject.source; sourceLink.target = '_blank'; sourceLink.rel = 'noopener noreferrer'; card.append(sourceLink);
        const detail = create('details', 'source-detail'); appendText(detail, 'summary', '', 'Belegstelle des Farbmaterials');
        for (const topic of availableTopics.filter(topic => topic.subjectId === 'ku-gs')) appendText(detail, 'p', 'source-small', topic.title + ' · ' + topic.releaseEvidence.competencyRef + ' Materialfassung: ' + topic.releaseEvidence.checkedAt + '.');
        card.append(detail); host.append(card); continue;
      }
      if (subject.id === 'ku' && activeGymMode === 'gymnasium') {
        const card = create('article', 'source-card');
        appendText(card, 'h3', '', subject.name);
        appendText(card, 'p', '', subject.plan + '. ' + subject.scope + '.');
        const link = create('a', 'source-link', 'Amtlichen Kunst-Lehrplan 2012 öffnen ↗');
        link.href = subject.source; link.target = '_blank'; link.rel = 'noopener noreferrer';
        card.append(link);
        const routes = availableTopics.filter(topic => topic.subjectId === subject.id && topic.released && isPaperAccessOnly(topic));
        if (routes.length) {
          const detail = create('details', 'source-detail');
          appendText(detail, 'summary', '', 'Belegstellen der freiwilligen Materialien');
          const list = create('ul');
          for (const topic of routes) {
            const evidence = topic.releaseEvidence;
            appendText(list, 'li', '', topic.title + ' · Materialweg · ' + levelLabel(topic) + '. ' + evidence.competencyRef + ' Quellen- und Materialstand geprüft am ' + evidence.checkedAt + '.');
          }
          detail.append(list); card.append(detail);
        }
        host.append(card);
        continue;
      }
      if (activeGymMode === 'gymnasium-6' && subject.id === 'es' && Array.isArray(subject.sourceEditions)) {
        renderVersionedEs6SourceCard(host, subject);
        continue;
      }
      const card = create('article', 'source-card');
      appendText(card, 'h3', '', subject.name);
      appendText(card, 'p', '', activeGymMode === 'gymnasium-6'
        ? subject.id === 'es'
          ? 'Gymnasium Klasse 6: Der Spanisch-Lehrplan ist für 2025/26 belegt. Fortgeltung 2026/27 und Unterrichtsfolge an deiner Schule sind noch offen.'
          : 'Gymnasium Klasse 6: Verbindlichkeit, Schulfolge und Quelle müssen je freigegebenem Thema gesondert geprüft sein.'
        : `Fassung und Jahrgang: ${subject.plan}. ${subject.scope}.`);
      const isGymnasiumMusic = subject.id === 'mu' && activeGymMode === 'gymnasium';
      const sourceStatus = activeGymMode === 'gymnasium-6'
        ? subject.id === 'es'
          ? 'Der Klasse-6-Spanischfall ist eine eng geprüfte Übung. Eine bestätigte 2026/27-Pflichtzuordnung folgt daraus noch nicht.'
          : 'Der bisherige Klasse-7-Quellenstand wird nicht als Klasse-6-Nachweis übernommen.'
        : subject.id === 'sp'
        ? 'Lehrplanquelle: Ministerielle Erprobungsfassung 2026; Klasse 7 ab 2026/27. Konkrete Sportspiele und weitere Bewegungsfelder wählt die Schule.'
        : subject.id === 'mnt'
        ? 'Lehrplanquelle: Ministerielle Erprobungsfassung 2026 intern geprüft; sie setzt MNT 2026/27 für Klasse 5 in Kraft. Ein passender Klasse-7-Bezug ist nicht belegt.'
        : subject.id === 'ge'
          ? 'Lehrplanquelle: Laut amtlicher Thüringer Gymnasiumsübersicht gilt der Lehrplan Geschichte 2021 für Klasse 7 im Schuljahr 2026/27. Welche Wahlthemen die Schule behandelt und in welcher Reihenfolge, ist offen.'
        : isGymnasiumMusic
          ? "Lehrplanquelle: Laut amtlicher Thüringer Gymnasiumsübersicht gilt der Lehrplan Musik 2012 für Klasse 7 im Schuljahr 2026/27."
        : currentIds.has(subject.id)
          ? 'Lehrplanquelle: Ministerielles Original 2026 intern geprüft; öffentlicher Datei-Abgleich steht aus.'
          : 'Lehrplanquelle: Fachstand aus der amtlichen Übersicht 2025/26; Gültigkeit 2026/27 noch offen.';
      appendText(card, 'p', 'source-status', sourceStatus);
      const link = create('a', 'source-link', isGymnasiumMusic ? "Amtlichen Musik-Lehrplan 2012 öffnen ↗" : subject.id === 'es' ? 'Amtlichen Spanisch-Lehrplan öffnen ↗' : activeGymMode === 'gymnasium-6' || subject.id !== 'sp' ? 'Amtliche Gymnasialübersicht öffnen ↗' : 'Amtliche Sportfassung öffnen ↗');
      link.href = isGymnasiumMusic ? subject.source : subject.id === 'es' ? subject.source : activeGymMode === 'gymnasium-6' || subject.id !== 'sp' ? overview : subject.source; link.target = '_blank'; link.rel = 'noopener noreferrer';
      card.append(link);
      if (subject.id === 'es' && activeGymMode === 'gymnasium-6') {
        const validity = create('a', 'source-link', 'Amtliche Gültigkeitsübersicht 2025/26 öffnen ↗');
        validity.href = 'https://www.schulportal-thueringen.de/get-data/cb0fc796-40e8-4305-b4d6-fbae88bdefa4/Uebersicht_Gueltigkeit_Lehrplaene.pdf';
        validity.target = '_blank'; validity.rel = 'noopener noreferrer';
        card.append(validity);
      }
      appendText(card, 'p', 'source-small', activeGymMode === 'gymnasium-6'
        ? subject.id === 'es'
          ? 'Die Fachfassung erläutert die Klasse-6-Ziele. Die getrennte amtliche Gültigkeitsübersicht belegt bisher nur das Schuljahr 2025/26.'
          : 'Der Link führt zur amtlichen Übersicht. Die passende Fachfassung und ihr Klasse-6-Status werden für jedes neue Thema einzeln belegt.'
        : subject.id === 'sp'
        ? 'Die amtliche Fachseite nennt den 2026er Plan. Die vorhandene Basketball-Regelkarte entstand dagegen aus dem älteren Plan und ersetzt keine Schulspielwahl.'
        : isGymnasiumMusic
          ? "Der Link führt zur amtlichen Fassung 2012. Die beiden älteren schriftlichen Übungen stammen aus diesem Plan. Ihre bisherigen Belegstellen und Prüfgrenzen gelten weiter."
        : 'Ein öffentlicher Direktlink zur hier beschriebenen Fachfassung wurde nicht sicher geprüft. Der Link führt zur amtlichen Fachübersicht; die erreichbare Datei kann davon abweichen.');
      if (subject.id === 'fr' && activeGymMode !== 'gymnasium-6') {
        appendText(card, 'p', 'source-status', 'Schulischer Sprachweg: Ein Elternbrief einer Schule für Klasse 5 im Schuljahr 2024/25 nennt Französisch als zweite Fremdsprache ab Klasse 6. Das belegt keinen einheitlichen Beginn an allen Gymnasien. Der konkrete Sprachweg und Lernstand sind hier nicht erfasst.');
        const schoolLink = create('a', 'source-link school-source-link', 'Suhler Elternbrief zur zweiten Fremdsprache öffnen ↗');
        schoolLink.href = 'https://www.eulegym.de/_files/ugd/e0a47f_542a0be4579b47a8b3b706cafe2fff68.pdf';
        schoolLink.target = '_blank'; schoolLink.rel = 'noopener noreferrer';
        card.append(schoolLink);
      }
      const published = availableTopics.filter(topic => topic.subjectId === subject.id && topic.released);
      const windPaper = subject.id === 'go' && published.find(topic => topic.id === 'go-g04-windstrom' && isPaperAccessOnly(topic));
      const nutcrackerPaper = subject.id === 'mu' && published.find(topic => topic.id === 'mu08-nussknacker-musik-und-tanz' && isPaperAccessOnly(topic));
      const h07bPaper = subject.id === 'ge' && published.find(topic => topic.id === 'ge-h07b-techniknetze-papier' && isPaperAccessOnly(topic));
      const erfurtPaper = subject.id === 'go' && published.find(topic => topic.id === 'go-g02-erfurt-virtueller-alltagsraum' && isPaperAccessOnly(topic) && topic.materialOnly === true && Array.isArray(topic.tasks) && topic.tasks.length === 0);
      const falterPaper = subject.id === 'bi' && published.find(topic => topic.id === 'bi-falter-koerperbau-entwicklung' && isPaperAccessOnly(topic) && topic.materialOnly === true && Array.isArray(topic.tasks) && topic.tasks.length === 0);
      const gm07Paper = subject.id === 'go' && published.find(topic => topic.id === 'go-gm07-stationsdaten-diagramm' && isPaperAccessOnly(topic) && topic.materialOnly === true && Array.isArray(topic.tasks) && topic.tasks.length === 0);
      const p61Paper = subject.id === 'en' && published.find(topic => topic.id === 'en-r-m3-strategiezyklus' && isPaperAccessOnly(topic) && topic.materialOnly === true && Array.isArray(topic.tasks) && topic.tasks.length === 0);
      const topics = published.filter(topic => !hasMaterialGuide(topic) && topic !== windPaper && topic !== nutcrackerPaper && topic !== h07bPaper && topic !== erfurtPaper && topic !== falterPaper && topic !== gm07Paper && topic !== p61Paper);
      const guides = published.filter(hasMaterialGuide);
      if (windPaper) {
        const detail = create('details', 'source-detail');
        appendText(detail, 'summary', '', 'Belegstelle zum freiwilligen Windstrommaterial');
        const list = create('ul');
        const evidence = windPaper.releaseEvidence;
        appendText(list, 'li', '', windPaper.title + ' · Materialweg · ' + levelLabel(windPaper) + '. ' + evidence.competencyRef + ' Quellen- und Materialstand geprüft am ' + evidence.checkedAt + '.');
        detail.append(list); card.append(detail);
      }
      if (nutcrackerPaper) {
        const detail = create('details', 'source-detail');
        appendText(detail, 'summary', '', 'Belegstelle zum freiwilligen Nussknackermaterial');
        const list = create('ul');
        const evidence = nutcrackerPaper.releaseEvidence;
        appendText(list, 'li', '', nutcrackerPaper.title + ' · Materialweg · ' + levelLabel(nutcrackerPaper) + '. ' + evidence.competencyRef + ' Quellen- und Materialstand geprüft am ' + evidence.checkedAt + '.');
        detail.append(list); card.append(detail);
      }
      if (h07bPaper) {
        const detail = create('details', 'source-detail');
        appendText(detail, 'summary', '', "Belegstelle zum freiwilligen Papiermaterial Bahn, Telegraph und Monet");
        const list = create('ul');
        const evidence = h07bPaper.releaseEvidence;
        appendText(list, 'li', '', h07bPaper.title + ' · Materialweg · ' + levelLabel(h07bPaper) + '. ' + evidence.competencyRef + ' Quellen- und Materialstand geprüft am ' + evidence.checkedAt + '.');
        detail.append(list); card.append(detail);
      }
      if (erfurtPaper) {
        const detail = create('details', 'source-detail');
        appendText(detail, 'summary', '', 'Belegstelle zum freiwilligen Erfurt-Material');
        const list = create('ul');
        const evidence = erfurtPaper.releaseEvidence;
        appendText(list, 'li', '', erfurtPaper.title + ' · Papiermaterial · ' + levelLabel(erfurtPaper) + '. ' + evidence.competencyRef + ' Quellen- und Materialstand geprüft am ' + evidence.checkedAt + '.');
        detail.append(list); card.append(detail);
      }
      if (falterPaper) {
        const detail = create('details', 'source-detail');
        appendText(detail, 'summary', '', 'Belegstelle zum freiwilligen Falter-Material');
        const list = create('ul');
        const evidence = falterPaper.releaseEvidence;
        appendText(list, 'li', '', falterPaper.title + ' · Papiermaterial · ' + levelLabel(falterPaper) + '. ' + evidence.competencyRef + ' Quellen- und Materialstand geprüft am ' + evidence.checkedAt + '.');
        detail.append(list); card.append(detail);
      }
      if (gm07Paper) {
        const detail = create('details', 'source-detail');
        appendText(detail, 'summary', '', 'Belegstelle zum freiwilligen Stationsdiagramm-Material');
        const list = create('ul');
        const evidence = gm07Paper.releaseEvidence;
        appendText(list, 'li', '', gm07Paper.title + ' · Papiermaterial · ' + levelLabel(gm07Paper) + '. ' + evidence.competencyRef + ' Quellen- und Materialstand geprüft am ' + evidence.checkedAt + '.');
        detail.append(list); card.append(detail);
      }
      if (p61Paper) {
        const detail = create('details', 'source-detail');
        appendText(detail, 'summary', '', 'Belegstelle zum freiwilligen Lernstrategie-Material');
        const list = create('ul');
        const evidence = p61Paper.releaseEvidence;
        appendText(list, 'li', '', p61Paper.title + ' · Schriftlicher Papierzugang · ' + levelLabel(p61Paper) + '. ' + evidence.competencyRef + ' Quellen- und Manuskriptstand: ' + evidence.checkedAt + '.');
        detail.append(list); card.append(detail);
      }
      if (topics.length || !guides.length) appendText(card, 'p', 'source-status', `Themenableitung: ${topics.length ? topics.map(topic => topic.title).join('; ') : 'Noch kein nutzbares Themenpaket aus diesem Fach.'}`);
      appendText(card, 'p', 'source-status', `Aufgabenprüfung: ${topics.length ? `${topics.length} intern geprüft${topics.length === 1 ? 'es Paket' : 'e Pakete'} mit Musterlösung` : 'Keine Aufgabe freigegeben'}. Keine Aussage über den aktuellen Schulstoff.`);
      if (topics.length) {
        const detail = create('details', 'source-detail');
        appendText(detail, 'summary', '', 'Belegstellen der geprüften Aufgaben');
        const list = create('ul');
        for (const topic of topics) appendText(list, 'li', '', `${topic.title} · ${levelLabel(topic)}. Eigene Aufgabenableitung: ${topic.releaseEvidence.competencyRef} Intern geprüft am ${topic.releaseEvidence.checkedAt}.`);
        detail.append(list); card.append(detail);
      }
      if (guides.length) {
        const detail = create('details', 'source-detail');
        appendText(detail, 'summary', '', 'Belegstellen der freiwilligen Anleitungen');
        const list = create('ul');
        for (const topic of guides) appendText(list, 'li', '', `${topic.title} · ${levelLabel(topic)}. ${topic.releaseEvidence.competencyRef} Quellen- und Materialstand geprüft am ${topic.releaseEvidence.checkedAt}.`);
        detail.append(list); card.append(detail);
      }
      host.append(card);
    }
  }

  function legacyPrintFormat(topics) {
    const hasPaperMaterial = topics.some(isMaterialOnly);
    return {
      materialOnly: topics.every(isMaterialOnly),
      hasMapMaterial: topics.some(isMapMaterial),
      manualBookOnly: !hasPaperMaterial && topics.every(topic => topic.tasks.every(task => task.manualBookReview)),
      unscoredNotesOnly: !hasPaperMaterial && topics.every(topic => topic.tasks.every(task => task.unscoredNote))
    };
  }

  function appendLegacyPrintHeader(parent, mode, format, heading = 'h1') {
    const {materialOnly, hasMapMaterial, manualBookOnly, unscoredNotesOnly} = format;
    appendText(parent, heading, '', materialOnly ? (mode === 'child' ? 'Materialübersicht' : 'Materialübersicht für Erwachsene') : mode === 'child' ? 'Arbeitsblatt' : unscoredNotesOnly ? 'Hinweisblatt für Erwachsene' : manualBookOnly ? 'Prüfblatt für Erwachsene' : 'Lösungsblatt für Erwachsene');
    appendText(parent, 'p', '', materialOnly ? (hasMapMaterial ? 'Diese Ausgabe ist eine Materialübersicht. Öffne die Karten am Bildschirm; Hinweise zu weiteren gewählten Materialien stehen beim jeweiligen Thema. Die Übersicht ersetzt keine tatsächliche Bearbeitung oder Beobachtung.' : 'Diese Ausgabe ist nur eine Materialübersicht. Die verlinkten PDF-Blätter separat öffnen und drucken. Die Übersicht ersetzt keine tatsächliche Bearbeitung oder Beobachtung.') : mode === 'child' ? 'Name: ____________________   Datum: __________' : unscoredNotesOnly ? 'Die Notizen und der getrennte Praxisbogen sind unbewertet. Nur eine tatsächlich beobachtete Handlung kann fachlich beurteilt werden.' : manualBookOnly ? 'Die Heidi-Beispiele zeigen die Methode. Inhaltliche Antworten nur mit dem tatsächlich gewählten Buch und derselben Ausgabe prüfen.' : 'Diese Musterlösungen erklären die Schritte. Offene Antworten brauchen eine persönliche Prüfung.');
    if (mode === 'child' && (heading === 'h1' || !materialOnly)) appendText(parent, 'p', 'print-feedback-note', 'Wenn du der App etwas rückmelden möchtest, schreibe die Rückmeldung selbst im Lernatlas. Antworten aus diesem Arbeitsblatt werden nicht automatisch zu deiner Rückmeldung hinzugefügt.');
  }

  function preparePrint(mode, ids = state.selected) {
    if (!learningContextAvailable()) return;
    const topics = ids.map(id => topicById.get(id)).filter(Boolean);
    if (topics.length === 0) { show('choose'); return; }
    const page = $('#print-surface'); page.replaceChildren();
    if (isGs()) appendText(page, 'p', 'print-context', 'Grundschule · Klasse 1 · 2026/27 · Kunsterziehung. ' + classificationLabel(gsContext.curriculumStatus, gsContext.localTeachingStatus));
    const legacyTopics = topics.filter(topic => !hasMaterialGuide(topic));
    const hasGuide = legacyTopics.length !== topics.length;
    const format = legacyTopics.length ? legacyPrintFormat(legacyTopics) : {materialOnly: true};
    const kicker = preview ? 'Lotte & Lea · Prüfmodus: kann ungeprüfte Aufgaben enthalten' : 'Lotte & Lea · Lernmaterial mit Quellenstand im Themenkatalog';
    if (!hasGuide) {
      appendText(page, 'p', 'print-kicker', kicker);
      if (isGs()) {
        appendText(page, 'h1', '', mode === 'adult' ? 'Materialübersicht für Erwachsene' : 'Materialübersicht');
        appendText(page, 'p', '', 'Diese Übersicht enthält die getrennten HTML-Karten als Verweise, keine Farbproben und keine beobachtete Leistung. Öffne die Karten separat; Zeigen und Sprechen reichen.');
      } else appendLegacyPrintHeader(page, mode, format);
    }
    for (const topic of topics) {
      const section = create('section', 'print-topic');
      if (hasGuide && topic === topics[0]) {
        appendText(section, 'p', 'print-kicker', kicker);
        appendText(section, 'h1', '', legacyTopics.length ? (mode === 'child' ? 'Lernmaterial für Kinder' : 'Lernmaterial für Erwachsene') : (mode === 'child' ? 'Anleitung' : 'Begleitung'));
      }
      if (hasMaterialGuide(topic)) {
        section.classList.add('print-material-guide');
        if (mode === 'child' && topic.id === 'mbi-i6-eigene-datenspur') section.classList.add('print-own-trace-child');
        if (mode === 'adult' && topic.id === 'mbi-i6-eigene-datenspur') section.classList.add('print-own-trace-adult');
        appendText(section, 'h2', '', `${subjectById.get(topic.subjectId).name} · ${topic.title}`);
        appendText(section, 'p', 'print-level', levelLabel(topic));
        appendText(section, 'p', 'print-context', topic.scope);
        appendMaterialGuide(section, topic, mode, true);
        page.append(section);
        continue;
      }
      if (mode === 'adult' && topic.id === 'go-ohra-datenkarte-papier' && isMaterialOnly(topic)) section.classList.add('print-ohra-material-overview');
      if (isMapMaterial(topic)) section.classList.add(mode === 'adult' ? 'print-map-material-adult' : 'print-map-material-child');
      if (mode === 'adult' && topic.id === 'de-appellrede-papier' && isMaterialOnly(topic)) section.classList.add('print-appell-overview-adult');
      if (mode === 'adult' && topic.id === 'ge-h02e-perspektiverzaehlung-papier' && isMaterialOnly(topic)) section.classList.add('print-h02e-overview-adult');
      const hideChildUpdate = mode === 'child' && topic.stagedUpdate?.childPrintAfterUnlock === true
        && state.answers[stagedUpdateMarker(topic)] !== 'ja';
      const hideChildFirstGate = mode === 'child' && topic.firstTaskGate
        && state.answers[`${topic.tasks[0].id}-erste-stufe-gezeigt`] !== 'ja';
      const hideChildReadingSource = mode === 'child' && topic.stagedReading
        && state.answers[`${topic.tasks[0].id}-text-gezeigt`] !== 'ja';
      const hideChildPromptContext = mode === 'child' && topic.stagedPrompt
        && state.answers[`${topic.tasks[0].id}-kontext-gezeigt`] !== 'ja';
      const hideChildReadingUpdate = mode === 'child' && topic.stagedReading
        && state.answers[`${topic.tasks[0].id}-update-gezeigt`] !== 'ja';
      const hideChildStoryLater = mode === 'child' && topic.imageStory
        && state.answers[`${topic.tasks[1].id}-fortsetzung-gezeigt`] !== 'ja';
      appendText(section, 'h2', '', `${subjectById.get(topic.subjectId).name} · ${topic.title}`);
      appendText(section, 'p', 'print-level', levelLabel(topic));
      if (hasGuide) appendLegacyPrintHeader(section, mode, isMaterialOnly(topic) ? legacyPrintFormat([topic]) : format, 'h3');
      if (isMaterialOnly(topic)) {
        const childPrintContext = typeof topic.practice?.childHandoutsPrintNote === 'string'
          ? topic.practice.childHandoutsPrintNote.trim() : '';
        appendText(section, 'p', 'print-context', mode === 'adult'
          ? (isGs() ? 'Materialübersicht: Kinderkarte und freiwillige Hilfe getrennt; Begleitung erst nach dem eigenen Versuch. Die verlinkten HTML-Karten separat öffnen und bei Bedarf drucken. Keine automatische Leistungsmessung.' : isMapMaterial(topic) ? 'Kartenarbeit: Die Beispielstellen und Rückmeldung folgen im Erwachsenenabschnitt. Beide Karten im Kartenbetrachter öffnen. Die eigene Auswahl und Auswertung des Kindes abwarten. Keine automatische Leistungsmessung.' : 'Papier-/Praxisweg: Diese Übersicht ist keine Erwachsenenlösung. Die getrennten Erwachsenen-PDFs separat öffnen und drucken; die dort genannte Reihenfolge und Darbietungsgrenzen beachten. Keine automatische Leistungsmessung.')
          : (childPrintContext || 'Papier-/Praxisweg: Diese Übersicht enthält nicht die verlinkten Arbeitsblätter. Öffne und drucke die Kinder-PDFs separat mit einer erwachsenen Person; verdeckte und spätere Blätter bleiben unter deren Kontrolle. Keine automatische Leistungsmessung.'));
      }
      if (mode === 'adult') appendAdultLanguageSupport(section, topic, true);
      if (mbiYearNote(topic)) appendText(section, 'p', 'print-context', mbiYearNote(topic));
      if (topic.prerequisite && !(topic.imageStory && mode === 'child')) appendText(section, 'p', 'print-context', topic.prerequisite);
      appendText(section, 'p', 'print-context', topic.imageStory && mode === 'child'
        ? 'Zuerst nur Bild 1 ansehen und Aufgabe 1 vor dem Hören festhalten. Die erwachsene Person führt Bilder und Rollen zweimal vor; Antworten und Hilfen selbst notieren. Das ist Lernfeedback, keine Schulnote.'
        : topic.introduction);
      if (topic.passage) appendText(section, 'p', 'print-passage', topic.passage);
      if (topic.printPassage) appendText(section, 'p', 'print-passage', topic.printPassage);
      if (topic.sourceCards) appendSourceCards(section, topic.sourceCards, true, topic.cardsHeading);
      if (topic.imageStory) {
        if (mode === 'child') appendText(section, 'p', 'print-context', hideChildStoryLater
          ? 'Druckfolge: Bild 1 und Aufgaben 1–2 zuerst; Bild 2/3 nur bei der Erwachsenen-Vorführung. Weitere Fragen erst nach Antwort 2.'
          : 'Bild 2/3 zeigt die erwachsene Person während der Vorführung; dieses Blatt enthält nur Bild 1. Papier allein beweist tatsächliches Hören nicht.');
        else appendText(section, 'p', 'print-context', topic.imageStory.adultNote);
        for (const image of mode === 'child' ? topic.imageStory.images.slice(0, 1) : topic.imageStory.images) {
          const figure = create('figure', 'print-diagram print-image-story');
          const img = create('img'); img.src = image.path; img.alt = image.alt;
          figure.append(img); appendText(figure, 'figcaption', '', image.caption);
          section.append(figure);
        }
      }
      if (topic.stagedReading && mode === 'adult') {
        appendText(section, 'p', 'print-passage', topic.stagedReading.text);
        if (topic.stagedReading.plan) {
          const figure = create('figure', 'print-diagram');
          const img = create('img'); img.src = topic.stagedReading.plan.path; img.alt = topic.stagedReading.plan.alt;
          figure.append(img); appendText(figure, 'figcaption', '', topic.stagedReading.plan.caption);
          section.append(figure);
        }
      }
      if (topic.stagedPrompt && mode === 'adult') appendText(section, 'p', 'print-passage', topic.stagedPrompt.text);
      if (topic.stagedPrompt && mode === 'child') appendText(section, 'p', 'print-context', hideChildPromptContext
        ? 'Druckfolge: Erst die eigene Vermutung notieren. Der Kontext und die weiteren Aufgaben werden danach im Übungsraum zum Kinderdruck freigegeben.'
        : 'Druckfolge: Die erste Seite mit der Vermutung zuerst bearbeiten. Die Kontextseite erst danach ansehen. Eine bedruckte Seite allein beweist diese Reihenfolge nicht.');
      if (topic.stagedReading && mode === 'child') appendText(section, 'p', 'print-context', hideChildReadingSource
        ? `Druckfolge: Hier ist zuerst nur die Titelvermutung. ${topic.stagedReading.plan ? 'Lesetext und Plan werden' : 'Der Lesetext wird'} freigegeben, nachdem du deine Vermutung festgehalten hast.`
        : hideChildReadingUpdate
          ? `Druckfolge: Zuerst die Titelvermutung, danach ${topic.stagedReading.plan ? 'Lesetext, Plan' : 'Lesetext'} und Hauptaufgaben bearbeiten. Die Änderung wird erst nach dem Festhalten der Hauptantworten zum Druck freigegeben.`
          : 'Druckfolge: Seite mit Titel und Vermutung zuerst bearbeiten. Die folgende Textseite erst danach ansehen; den Änderungstext erst nach den Hauptaufgaben ansehen. Eine bedruckte Seite allein beweist diese Reihenfolge nicht.');
      if (topic.firstTaskGate && mode === 'child') {
        const afterLabel = topic.firstTaskGate.afterLabel || 'B–D';
        appendText(section, 'p', 'print-context', hideChildFirstGate
          ? (topic.firstTaskGate.printBefore || `Druckfolge: Zuerst nur A aus dem Gedächtnis bearbeiten. ${afterLabel} werden nach dem Festhalten von A im Übungsraum zum Kinderdruck freigegeben. Papier allein beweist keinen Hilfsmittelverzicht.`)
          : hideChildUpdate
            ? (topic.firstTaskGate.printAfter || `Druckfolge: A ist festgehalten. Jetzt ${afterLabel} bearbeiten. Der freiwillige Transfer wird erst danach zum Kinderdruck freigegeben.`)
            : (topic.firstTaskGate.printComplete || `Druckfolge: A zuerst, dann ${afterLabel}, zuletzt der freiwillige Transfer. Papier allein beweist keinen Hilfsmittelverzicht.`));
      }
      if (topic.stagedUpdate && !topic.firstTaskGate && !topic.imageStory && mode === 'child') appendText(section, 'p', 'print-context', hideChildUpdate
        ? (topic.stagedUpdate.feedbackBeforeUnlock ? `Druckfolge: Zuerst die Hauptaufgaben ${topic.stagedUpdate.mainLabel || 'A–C'} bearbeiten und deine Antworten festhalten. Besprich sie mit einer erwachsenen Person. Erst nach ihrer Rückmeldung und deiner Bestätigung im Übungsraum wird die Zusatzseite freigegeben. Die App kann das Gespräch nicht selbst prüfen.` : `Druckfolge: Zuerst die Hauptaufgaben ${topic.stagedUpdate.mainLabel || 'A–C'} bearbeiten. Die Zusatzseite wird nach dem Festhalten dieser Antworten im Übungsraum freigegeben.`)
        : `Druckfolge: Zuerst die Hauptaufgaben ${topic.stagedUpdate.mainLabel || 'A–C'} auf den ersten Seiten bearbeiten. ${topic.stagedUpdate.feedbackBeforeUnlock ? 'Besprich deine Antworten mit einer erwachsenen Person und erhalte Rückmeldung, bevor du die Zusatzseite ansiehst. Die App kann das Gespräch nicht selbst prüfen. ' : ''}${topic.stagedUpdate.printNote || `Die spätere ${topic.stagedUpdate.kind === 'variant' ? 'Variante' : 'Korrektur'} auf der Zusatzseite erst danach ansehen.`} Papier allein beweist diese Reihenfolge nicht.`);
      if (topic.diagram && !topic.diagram.afterFirstTask && (mode === 'child' || topic.diagram.adultPrint !== false)) {
        const figure = create('figure', 'print-diagram');
        const img = create('img'); img.src = topic.diagram.path; img.alt = topic.diagram.alt;
        figure.append(img); appendText(figure, 'figcaption', '', topic.diagram.caption);
        section.append(figure);
        if (topic.diagram.textAlternative) appendText(section, 'p', 'print-context', `Textzugang zu Bild A (bei Nutzung Textentnahme, keine eigene Bildbeobachtung): ${topic.diagram.textAlternative}`);
      }
      if (topic.lab) {
        appendText(section, 'p', 'print-context', `${topic.lab.title}: im Lernatlas beim Thema öffnen. ${topic.lab.printNote}${topic.released && topic.lab.published !== false ? ` Direktadresse: ${topic.lab.publicUrl}` : ''}`);
        if (mode === 'adult' && topic.lab.scoredInteraction !== false) {
          const observationNote = topic.id === 'mbi-farbkarten-tabellenlabor'
            ? 'Geschriebene Antworten beweisen Formeleingabe und Neuberechnung nach B6-Änderung nicht.'
            : topic.id === 'ma-vierkarten-simulation'
              ? 'Geschriebene Antworten beweisen weder die drei Simulationsstufen noch ein eigenständig gezeichnetes Papierdiagramm.'
              : topic.id === 'de-leseraeume-diagramm'
              ? 'Geschriebene Antworten beweisen den Wechsel von Tag und Messgrösse nicht.'
              : topic.id === 'mbi-lesepause-medienwerkstatt'
                ? 'Geschriebene Antworten beweisen Herunterladen, Wiederöffnen und Überarbeiten zweier eigener HTML-Fassungen nicht.'
              : 'Geschriebene Antworten beweisen Filter-, Änderungs- und Rückstellklicks nicht.';
          appendText(section, 'p', 'print-context', `Praktische Bedienpunkte nur nach tatsächlich beobachteten Schritten vergeben. Ohne beobachtete Durchführung: „nicht erhoben“ statt 0 Punkte oder einer scheinbar vollständigen Gesamtsumme. ${observationNote}`);
        }
      }
      if (topic.audio) {
        appendText(section, 'p', 'print-context', `${topic.audio.title}: ${topic.audio.childPrintNote}${topic.released ? ` Audio im Online-Lernatlas: ${topic.audio.publicUrl}` : ''}`);
        if (mode === 'adult') {
          appendText(section, 'p', 'print-context', topic.audio.adultNote);
          appendText(section, 'p', 'print-audio-transcript', `Transkript – erst nach der Hörbearbeitung zeigen:\n${topic.audio.transcript}`);
        }
      }
      if (topic.liveReading) {
        appendText(section, 'p', 'print-context', `${topic.liveReading.title}: ${topic.liveReading.childPrintNote}`);
        if (mode === 'adult') {
          appendText(section, 'p', 'print-context', topic.liveReading.adultNote);
          appendText(section, 'p', 'print-live-reading-script', `Vorlesetext – vor der Hörbearbeitung verdecken:\n${topic.liveReading.script}`);
        }
      }
      if (topic.reading) {
        appendText(section, 'p', 'print-context', `${topic.reading.title}: ${topic.reading.printNote} Leseadresse: ${topic.reading.publicUrl}`);
        if (mode === 'adult') appendText(section, 'p', 'print-context', topic.reading.adultNote);
      }
      let finalPrintedTask = null;
      let stagedUpdatePrint = null;
      for (const [index, task] of topic.tasks.entries()) {
        if (hideChildFirstGate && index > 0) continue;
        if (hideChildStoryLater && index > 1) continue;
        if (hideChildUpdate && index >= (topic.stagedUpdate.mainTaskCount ?? topic.tasks.length - 1)) continue;
        if (hideChildReadingSource && index > 0) continue;
        if (hideChildPromptContext && index > 0) continue;
        if (hideChildReadingUpdate && index === topic.tasks.length - 1) continue;
        if (index === 1 && topic.diagram?.afterFirstTask && (mode === 'child' || topic.diagram.adultPrint !== false)) {
          const figure = create('figure', 'print-diagram');
          figure.classList.add('print-gated-diagram');
          const img = create('img'); img.src = topic.diagram.path; img.alt = topic.diagram.alt;
          figure.append(img); appendText(figure, 'figcaption', '', topic.diagram.caption);
          section.append(figure);
        }
        const item = create('div', 'print-task'); item.dataset.taskId = task.id;
        if (topic.stagedUpdate && mode === 'adult' && index === (topic.stagedUpdate.mainTaskCount ?? topic.tasks.length - 1) - 1) item.classList.add('print-keep-together');
        appendText(item, 'h3', '', topic.practiceBeforeLastTask ? task.prompt : `${index + 1}. ${task.prompt}`);
        if (mode === 'adult' && task.helpAfterAttempt) appendText(item, 'p', 'muted', `Hilfe nach Erstversuch: ${state.answers[`${task.id}-hilfe-genutzt`] === 'ja' ? 'genutzt' : 'nicht als genutzt vermerkt'}. Dieser Status ist keine automatische Leistungsbewertung.`);
        if (mode === 'child') {
          if (task.options) task.options.forEach(option => appendText(item, 'p', '', `☐ ${option}`));
          else {
            const lines = create('div', 'writing-lines');
            for (let line = 0; line < (task.writingLines ?? (task.kind === 'reflection' ? 6 : 4)); line++) lines.append(create('div', 'writing-line'));
            item.append(lines);
          }
        } else {
          appendText(item, 'p', 'sample-answer', `${task.unscoredNote ? 'Hinweis ohne Bewertung' : task.manualBookReview ? 'Methodenbeispiel zu Heidi, kein Inhaltsschlüssel für dieses Buch' : 'Lösung'}: ${task.sample || task.correctLabel || task.correct}`);
          const ol = create('ol'); (task.explanation || task.criteria || []).forEach(step => appendText(ol, 'li', '', step)); item.append(ol);
        }
        section.append(item);
        if (mode === 'child' && task.printHelpAfterUse && task.helpAfterAttempt && state.answers[`${task.id}-hilfe-genutzt`] === 'ja') {
          appendText(section, 'p', 'print-context', `Wortstütze nach eigenem Versuch: ${task.helpAfterAttempt}`);
        }
        if (index === topic.tasks.length - 1) finalPrintedTask = item;
        if (topic.stagedPrompt && mode === 'child' && index === 0 && !hideChildPromptContext) appendText(section, 'p', 'print-staged-source print-passage', topic.stagedPrompt.text);
        if (topic.stagedReading && mode === 'child' && index === 0 && !hideChildReadingSource) {
          appendText(section, 'p', 'print-staged-source print-passage', topic.stagedReading.text);
          if (topic.stagedReading.plan) {
            const figure = create('figure', 'print-diagram');
            const img = create('img'); img.src = topic.stagedReading.plan.path; img.alt = topic.stagedReading.plan.alt;
            figure.append(img); appendText(figure, 'figcaption', '', topic.stagedReading.plan.caption);
            section.append(figure);
          }
        }
        if (topic.stagedReading && index === topic.tasks.length - 2 && !hideChildReadingUpdate) {
          appendText(section, 'p', mode === 'child' ? 'print-staged-update print-passage' : 'print-passage', topic.stagedReading.updateText);
        }
        if (topic.stagedUpdate && index === (topic.stagedUpdate.mainTaskCount ?? topic.tasks.length - 1) - 1 && !hideChildUpdate) {
          stagedUpdatePrint = appendText(section, 'p', mode === 'child' ? 'print-staged-update print-passage' : 'print-passage', topic.stagedUpdate.text);
          if (topic.stagedUpdate.image) {
            const image = topic.stagedUpdate.image;
            const figure = create('figure', 'print-diagram');
            const img = create('img'); img.src = image.path; img.alt = image.alt;
            figure.append(img); appendText(figure, 'figcaption', '', image.caption);
            section.append(figure);
            if (image.textAlternative) appendText(section, 'p', 'print-context', `Textzugang zu Bild B (bei Nutzung Textentnahme): ${image.textAlternative}`);
          }
        }
      }
      if (topic.practice) {
        const practiceSection = create('section', 'print-practice');
        appendText(practiceSection, 'h3', '', topic.practice.title);
        appendText(practiceSection, 'p', '', mode === 'child' ? topic.practice.childNote : topic.practice.printAdultNote || topic.practice.adultNote);
        if (mode === 'adult') for (const paragraph of topic.practice.printAdultGuide || topic.practice.adultGuide || []) appendText(practiceSection, 'p', '', paragraph);
        if (!(mode === 'adult' && isPaperAccessOnly(topic))) {
        const list = create('ol');
        (mode === 'child' ? topic.practice.childSteps : topic.practice.adultCriteria).forEach((step, index) => {
          const item = appendText(list, 'li', '', mode === 'child' ? step : topic.practice.observationKind === 'private-reflection'
            ? `${step}  ☐ selbst erklärt (2)  ☐ mit Hilfe (1)  ☐ noch nicht gezeigt (0 nur nach freiwilligem Versuch)  ☐ nicht erhoben (—)`
            : topic.practice.unscored === true
            ? `${step}  ${topic.practice.printObservationLabels || '☐ beobachtet  ☐ nicht beobachtet  ☐ keine Gelegenheit  ☐ nicht anwendbar'}. Namenlose Kurznotiz: ____________________`
            : `${step}  Punkte: ____`);
          const lineCount = topic.practice.childStepWritingLines?.[index] || 0;
          if (mode === 'child' && Number.isInteger(lineCount) && lineCount > 0) {
            const lines = create('div', 'writing-lines');
            for (let line = 0; line < lineCount; line++) lines.append(create('div', 'writing-line'));
            item.append(lines);
          }
        });
        practiceSection.append(list);
        }
        if (mode === 'adult' && topic.practice.adultSupplementalCriteria) {
          appendText(practiceSection, 'h4', '', topic.practice.adultSupplementalTitle);
          appendText(practiceSection, 'p', '', topic.practice.adultSupplementalNote);
          const supplemental = create('ol');
          topic.practice.adultSupplementalCriteria.forEach(step => appendText(supplemental, 'li', '', step));
          practiceSection.append(supplemental);
        }
        if (mode === 'child') for (const external of topic.practice.externalLinks || []) appendText(practiceSection, 'p', 'print-context', `${external.label}: ${external.url}. ${external.printNote || 'Nur freiwillig öffnen; keine Antworten oder persönlichen Angaben veröffentlichen.'}`);
        if (mode === 'child' && !topic.practice.childStepWritingLines && Number.isInteger(topic.practice.childWritingLines) && topic.practice.childWritingLines > 0) {
          const lines = create('div', 'writing-lines');
          for (let line = 0; line < topic.practice.childWritingLines; line++) lines.append(create('div', 'writing-line'));
          practiceSection.append(lines);
        }
        if (mode === 'child' && isPaperAccessOnly(topic)) {
          const localPaperPreview = preview || !topic.released;
          for (const handout of topic.practice.childHandouts || []) {
            const target = localPaperPreview ? handout.path : handout.publicUrl;
            const stage = localPaperPreview ? 'Lokale Vorschau: ' : '';
            appendText(practiceSection, 'p', 'print-context', `${stage}${handout.label}: ${target}`);
          }
        } else {
        if (mode === 'child') for (const handout of topic.practice.childHandouts || []) appendText(practiceSection, 'p', 'print-context', topic.released
          ? (topic.practice.childHandoutsPrintNote ? `${topic.practice.childHandoutsPrintNote} ${handout.publicUrl || handout.path}.` : `Freiwillige Zusatzkarte separat im Lernatlas öffnen und drucken: ${handout.publicUrl || handout.path}. Ohne echte Sprech- und Feedbackrunde ist sie nur eine Anleitung.`)
          : (isMapMaterial(topic) ? `Lokale Vorschau: Beide Karten über ${handout.path} am Bildschirm öffnen; noch nicht online. ${topic.practice.childHandoutsPrintNote || ''}` : `Lokale Vorschau: Zusatzkarte im Lernatlas über ${handout.path} öffnen und drucken; noch nicht online. Ohne echte Sprech- und Feedbackrunde ist sie nur eine Anleitung.`));
        }
        if (mode === 'adult') {
          const localPaperPreview = preview || !topic.released;
          if (isPaperAccessOnly(topic) && localPaperPreview) {
            for (const handout of topic.practice.handouts || []) appendText(practiceSection, 'p', 'print-context', `Lokale Vorschau: ${handout.label}: ${handout.path}`);
          } else if (isMapMaterial(topic) && !topic.released) {
            for (const handout of topic.practice.handouts || []) appendText(practiceSection, 'p', 'print-context', `${handout.label}: lokale Vorschau ${handout.path} am Bildschirm öffnen; noch nicht online.`);
          } else if (topic.practice.printAdultHandoutsNote) appendText(practiceSection, 'p', 'print-context', topic.practice.printAdultHandoutsNote);
          else {
          for (const handout of topic.practice.handouts || []) appendText(practiceSection, 'p', 'print-context', topic.released
            ? `${handout.label}: ${handout.publicUrl || handout.path}. ${topic.practice.handoutsNote || 'Nur zur passenden Phase und ohne Erwachsenenlösung ausgeben.'}`
            : `${handout.label}: lokale Vorschau ${handout.path}, noch nicht online. Nur zur passenden Phase ausgeben.`);
          }
          if (!isPaperAccessOnly(topic)) {
          if (topic.practice.observationKind === 'private-reflection') {
            appendText(practiceSection, 'p', '', 'Ohne freiwilliges Gespräch: alle vier Kriterien nicht erhoben. Nichtnutzung oder Nichtauskunft ist keine Fehlleistung. Nur bei fairer Gelegenheit für alle vier Kriterien: Gesprächsbeobachtung ____ / 8; sonst keine vergleichbare Summe. Keine Namen, Bereichswahl, persönlichen Aussagen oder Stichwörter auf dem Bogen notieren.');
          } else if (topic.practice.unscored === true) {
            appendText(practiceSection, 'p', '', topic.practice.printObservationFooter || 'Je Zeile nur nach zulässiger Beobachtung markieren; „keine Gelegenheit“ ist keine Fehlleistung.');
            if (topic.subjectId === 'sp') {
              appendText(practiceSection, 'p', '', topic.practice.printContextLine || 'Schulspiel und geltende Schulregel/Quelle: ______________________________________________');
              appendText(practiceSection, 'p', '', 'Ohne Unterrichtsbeobachtung: nicht erhoben; das Raster bleibt leer. Selbstbericht ist kein Bewegungsnachweis. Keine Punkte, Summe oder Sportnote.');
            } else {
              appendText(practiceSection, 'p', '', 'Übung und verwendete Grundlage: ______________________________________________________________');
              appendText(practiceSection, 'p', '', 'Ohne tatsächliche Beobachtung: nicht erhoben; das Raster bleibt leer. Ein Selbstbericht belegt die Handlung nicht. Dieser Bogen vergibt keine zusätzlichen Punkte oder Schulnote.');
            }
          } else if (topic.practice.noTotal === true) {
            appendText(practiceSection, 'p', '', topic.practice.printObservationFooter || 'Je Kriterium nur nach fairer Gelegenheit werten; sonst nicht erhoben. Keine Gesamtsumme bilden.');
            appendText(practiceSection, 'p', '', 'Tatsächlich gehörte Äusserung und verwendete Hilfe: ________________________________________________________');
          } else {
            const observationMax = Number.isInteger(topic.practice.observationMax) ? topic.practice.observationMax : 16;
            const observationLabel = topic.practice.observationLabel || 'Vortrag';
            if (topic.practice.observationKind === 'software-practice') {
              appendText(practiceSection, 'p', '', `Beobachtung: ☐ selbst durchgeführt  ☐ mit Hilfe  ☐ nach Versuch nicht korrekt  ☐ nicht erhoben. Ohne direkte ${observationLabel} keine Praxiswertung.`);
              appendText(practiceSection, 'p', '', 'Beobachtete Tabellen-, Beziehungs- und Abfrageschritte: _______________________________________________');
              appendText(practiceSection, 'p', '', `Nur vollständig beobachtete B/C-Teilrubriken werten: Praxis ____ / ${observationMax}. Bei „nicht erhoben“ Teilpunkte getrennt ausweisen; keine Gesamtsumme /20. Die Transferhandlung bleibt unbepunktet.`);
            } else if (topic.practice.observationKind === 'school-measurement') {
              appendText(practiceSection, 'p', '', `Beobachtung: ☐ durchgeführt  ☐ mit Hilfe  ☐ abgebrochen  ☐ nicht erhoben. Ohne ${observationLabel} keine Punktzahl eintragen.`);
              appendText(practiceSection, 'p', '', 'Freigegebene Geräte, Messbereiche und schulische Sicherheitsregel: __________________________________________');
              appendText(practiceSection, 'p', '', 'Tatsächlich beobachtete Handlung, Messgrenze oder Abbruchgrund: ___________________________________________');
              appendText(practiceSection, 'p', '', `Nur bei Durchführung und fairer Gelegenheit für alle Kriterien: Summe Schul-Praxisbeobachtung ____ / ${observationMax}. Bei „—“ keine vergleichbare Gesamtsumme. Kein automatisches Urteil und keine Schulnote.`);
            } else if (topic.practice.observationKind === 'collaborative-product') {
              appendText(practiceSection, 'p', '', `Beobachtung: ☐ zu zweit durchgeführt  ☐ teilweise  ☐ keine zweite Person  ☐ nicht erhoben. Ohne ${observationLabel} keine Punktzahl eintragen.`);
              appendText(practiceSection, 'p', '', 'Person B: ☐ Kind/Jugendliche  ☐ erwachsen. Beobachtete Beiträge beider Personen: __________________________');
              appendText(practiceSection, 'p', '', 'V1/V2, Wiederöffnen und gemeinsamer Beschluss tatsächlich gesehen: _____________________________________');
              appendText(practiceSection, 'p', '', `Nur bei tatsächlicher Zusammenarbeit und Gelegenheit für alle Kriterien: Summe Praxisbeobachtung ____ / ${observationMax}. Bei „—“ keine vergleichbare Gesamtsumme. Kein automatisches Urteil und keine Schulnote.`);
            } else {
              appendText(practiceSection, 'p', '', `Beobachtung: ☐ gehört  ☐ mit Hilfe  ☐ offen  ☐ nicht erhoben. Ohne ${observationLabel} keine Punktzahl eintragen.`);
              appendText(practiceSection, 'p', '', 'Vorher vereinbarte Hilfen / verwendete Stichwortstützen: ____________________________________________________');
              appendText(practiceSection, 'p', '', 'Nachgereichte Hinweise und tatsächlich Gehörtes: _______________________________________________________');
              appendText(practiceSection, 'p', '', `Nur bei Durchführung und fairer Gelegenheit für alle Kriterien: Summe mündliche Übung ____ / ${observationMax}. Bei „—“ keine vergleichbare Gesamtsumme. Kein automatisches Urteil und keine Schulnote.`);
            }
          }
          }
        }
        if ((topic.practiceBeforeLastTask || placeMntHelpBeforeVariant(topic)) && stagedUpdatePrint) section.insertBefore(practiceSection, stagedUpdatePrint);
        else if (topic.practiceBeforeLastTask && finalPrintedTask) section.insertBefore(practiceSection, finalPrintedTask);
        else section.append(practiceSection);
      }
      page.append(section);
    }
    document.body.dataset.printMode = format.materialOnly ? `material-${preview ? 'preview' : 'release'}` : `${mode === 'adult' && format.unscoredNotesOnly ? 'adult-note' : mode}-${preview ? 'preview' : 'release'}`;
    window.print();
  }
  $('#print-children').addEventListener('click', () => preparePrint('child'));
  $('#print-adult').addEventListener('click', () => preparePrint('adult'));
  $('#print-current-child').addEventListener('click', () => preparePrint('child', state.active ? [state.active] : []));
  $('#print-home-child').addEventListener('click', () => preparePrint('child', state.active ? [state.active] : []));

  $('#export-progress').addEventListener('click', () => {
    if (!learningContextAvailable()) return;
    const descriptor = storageDescriptor(activeGymMode); if (!descriptor) return;
    const grade6 = activeGymMode === 'gymnasium-6', gs = isGs();
    const content = JSON.stringify({ format: 'lotte-lea-local-backup', version: descriptor.backupVersion, profile: descriptor.profile,
      ...(gs ? { contextId: gsMode, schoolMode: gsMode, schoolYear: '2026/27' } : grade6 ? { schoolMode: 'gymnasium-6' } : {}),
      exportedAt: new Date().toISOString(), selected: state.selected, active: state.active, answers: state.answers }, null, 2);
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = create('a'); link.href = url; link.download = `${gs ? 'grundschule-klasse1-2026-27-auswahl' : grade6 ? 'gymnasium-klasse6-lernstand' : 'gymnasium-lernstand'}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('#backup-status').textContent = gs ? 'Private Themenauswahl heruntergeladen; keine Antworten oder Farbproben enthalten.' : 'Private Sicherung heruntergeladen. Bitte geschützt aufbewahren; sie enthält Antworten.';
  });
  $('#import-progress').addEventListener('change', async event => {
    if (!learningContextAvailable()) { event.target.value = ''; return; }
    const file = event.target.files?.[0];
    if (!file) return;
    const importMode = activeGymMode, importEpoch = contextEpoch, importTopicIds = new Set(topicById.keys());
    const status = $('#backup-status');
    try {
      const validTaskIds = new Set(availableTopics.flatMap(topic => topic.tasks.map(task => task.id)));
      for (const topic of availableTopics) for (const question of topic.autoCheck?.questions || []) validTaskIds.add(question.id);
      const validMarkerIds = new Set();
      for (const topic of availableTopics) {
        const firstId = topic.tasks[0]?.id;
        if (firstId && topic.stagedReading) {
          validMarkerIds.add(`${firstId}-text-gezeigt`);
          validMarkerIds.add(`${firstId}-update-gezeigt`);
        } else if (firstId && topic.imageStory) {
          validMarkerIds.add(`${firstId}-bilder-gezeigt`);
          validMarkerIds.add(`${topic.tasks[1].id}-fortsetzung-gezeigt`);
          validMarkerIds.add(`${firstId}-update-gezeigt`);
        } else if (firstId && topic.stagedPrompt) {
          validMarkerIds.add(`${firstId}-kontext-gezeigt`);
        } else if (firstId && topic.firstTaskGate) {
          validMarkerIds.add(`${firstId}-erste-stufe-gezeigt`);
          validMarkerIds.add(`${firstId}-update-gezeigt`);
        } else if (firstId && topic.stagedUpdate) {
          validMarkerIds.add(`${firstId}-update-gezeigt`); // Preserve older local backups after a staged-topic revision.
          validMarkerIds.add(stagedUpdateMarker(topic));
        }
        for (const task of topic.tasks) if (task.helpAfterAttempt) {
          validMarkerIds.add(`${task.id}-hilfe-erstversuch`);
          validMarkerIds.add(`${task.id}-hilfe-genutzt`);
        }
      }
      // JSON may encode one UTF-16 code unit as six ASCII bytes (for example a control character).
      // Bound a full valid yearly backup, rather than rejecting the app's own larger exports.
      const maxAnswerChars = 5000;
      const maxBackupBytes = Math.max(1024 * 1024, 65536
        + [...validTaskIds].reduce((sum, id) => sum + 6 * id.length + 6 * maxAnswerChars + 8, 0)
        + [...validMarkerIds].reduce((sum, id) => sum + 6 * id.length + 6 * 'ja'.length + 8, 0)
        + availableTopics.reduce((sum, topic) => sum + 6 * topic.id.length + 8, 0));
      if (file.size > maxBackupBytes) throw new Error('Datei ist für diesen Lernbereich zu groß. Bitte verwende eine unveränderte Lernstand-Sicherung.');
      const imported = JSON.parse(await file.text());
      if (!learningContextAvailable() || activeGymMode !== importMode || contextEpoch !== importEpoch) throw new Error('Der Lernbereich wurde während des Imports gewechselt.');
      const matchingBackup = importMode === gsMode
        ? imported.version === 3 && imported.profile === gsMode && imported.contextId === gsMode && imported.schoolMode === gsMode && imported.schoolYear === '2026/27' && imported.answers && typeof imported.answers === 'object' && !Array.isArray(imported.answers) && Object.keys(imported.answers).length === 0
        : importMode === 'gymnasium-6'
        ? imported.version === 2 && imported.profile === 'gymnasium-6' && imported.schoolMode === 'gymnasium-6'
        : imported.version === 1 && (imported.profile === undefined || imported.profile === 'lotte');
      if (imported.format !== 'lotte-lea-local-backup' || !matchingBackup || !Array.isArray(imported.selected) || !imported.answers || typeof imported.answers !== 'object' || Array.isArray(imported.answers)) throw new Error('Dateiformat, Version oder Lernbereich passt nicht.');
      if (imported.selected.some(id => !importTopicIds.has(id)) || Object.entries(imported.answers).some(([id, value]) =>
        typeof value !== 'string' || (validMarkerIds.has(id) ? value !== 'ja' : !validTaskIds.has(id) || value.length > 5000))) throw new Error('Sicherung enthält unbekannte Themen oder ungültige Antworten.');
      for (const topic of availableTopics) validateImportedPhaseAnswers(topic, imported.answers);
      if (!window.confirm(`Diese Sicherung ersetzt den bisherigen Stand für ${importMode === gsMode ? 'Grundschule Klasse 1 · 2026/27' : 'Gymnasium Klasse ' + (importMode === 'gymnasium-6' ? '6' : '7')} in diesem Browser. Fortfahren?`)) { status.textContent = 'Import abgebrochen; bisheriger Stand bleibt erhalten.'; return; }
      if (!learningContextAvailable() || activeGymMode !== importMode || contextEpoch !== importEpoch) throw new Error('Der Lernbereich wurde während des Imports gewechselt.');
      const nextState = { selected: [...new Set(imported.selected)], active: imported.selected.includes(imported.active) ? imported.active : imported.selected[0] || null, answers: imported.answers };
      try { writeState(nextState, importMode); }
      catch { throw new Error('Der neue Stand konnte im Browser nicht gespeichert werden. Der bisherige Stand bleibt erhalten. Bewahre die Sicherungsdatei auf.'); }
      state = nextState;
      renderAdult();
      status.textContent = 'Sicherung importiert. Der bisherige Stand wurde ersetzt.';
    } catch (error) { status.textContent = `Import nicht möglich: ${error.message}`; }
    finally { event.target.value = ''; }
  });

  const recipient = window.LOTTE_CONTACT_EMAIL || '';
  $('#contact-setup-status').textContent = recipient ? 'Der Entwurf ist an Robert adressiert. Prüfe ihn vor dem Senden im E-Mail-Programm.' : 'Der E-Mail-Kontakt ist noch nicht eingerichtet.';
  const feedbackTopic = $('#feedback-topic');
  function allowedFeedbackTopic(id) {
    if (isGs() || materialGuideIds.has(id)) return undefined;
    return topicById.get(id);
  }

  function clearGuideFeedbackReference() {
    if (!materialGuideIds.has(feedbackTopic.value)) return;
    feedbackTopic.value = '';
    if ($('#feedback-area').value === 'Lernen und Antwortprüfung') $('#feedback-area').value = '';
    const draft = $('#feedback-preview');
    draft.hidden = true;
    draft.querySelector('pre').textContent = '';
    $('#feedback-open-mail').setAttribute('href', '#');
  }

  function updateFeedbackTopics() {
    if (isGs()) {
      // GS has no contextual contact route; generic contact remains manually unassigned.
      $('#feedback-profile').value = '';
      feedbackTopic.value = ''; feedbackTopic.disabled = true;
      if ($('#feedback-area').value === 'Lernen und Antwortprüfung') $('#feedback-area').value = '';
      const preview = $('#feedback-preview'); preview.hidden = true; preview.querySelector('pre').textContent = '';
      $('#feedback-open-mail').setAttribute('href', '#');
    }
    clearGuideFeedbackReference();
    feedbackTopic.replaceChildren();
    const empty = create('option', '', 'Optional wählen'); empty.value = ''; feedbackTopic.append(empty);
    for (const topic of availableTopics) {
      if (!allowedFeedbackTopic(topic.id)) continue;
      const option = create('option', '', `${subjectById.get(topic.subjectId).name} · ${topic.title} (${levelLabel(topic)})`);
      option.value = topic.id;
      feedbackTopic.append(option);
    }
  }
  for (const id of ['feedback-profile', 'material-profile']) {
    const optional = create('option', '', 'Nicht angegeben'); optional.value = '';
    $(`#${id}`).prepend(optional); $(`#${id}`).value = '';
  }
  feedbackTopic.disabled = true;
  for (const kind of ['feedback', 'material']) $(`#${kind}-form`).hidden = true;
  document.querySelectorAll('[data-contact-choice]').forEach(choice => choice.addEventListener('click', () => {
    for (const button of document.querySelectorAll('[data-contact-choice]')) {
      const selected = button === choice;
      button.setAttribute('aria-expanded', String(selected));
      button.classList.toggle('selected', selected);
      $(`#${button.dataset.contactChoice}-form`).hidden = !selected;
    }
    const heading = $(`#${choice.dataset.contactChoice}-form h2`);
    heading.tabIndex = -1; heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }));
  function openLotteFeedback() {
    if (isGs() || !learningContextAvailable() || materialGuideIds.has(state.active)) return;
    show('feedback');
    $('[data-contact-choice="feedback"]').click();
    $('#feedback-profile').value = 'Gymnasium';
    $('#feedback-profile').dispatchEvent(new Event('change'));
    $('#feedback-topic').value = allowedFeedbackTopic(state.active)?.id || '';
    $('#feedback-area').value = 'Lernen und Antwortprüfung';
  }
  $('#feedback-from-work').addEventListener('click', openLotteFeedback);
  $('#feedback-from-home').addEventListener('click', openLotteFeedback);
  function prepareDraft(kind, subject, body) {
    const previewBox = $(`#${kind}-preview`);
    const status = $(`#${kind}-status`);
    if (!recipient) { status.textContent = 'Es ist noch keine Empfängeradresse eingerichtet.'; return; }
    previewBox.querySelector('pre').textContent = `An: ${recipient}\nBetreff: ${subject}\n\n${body}`;
    previewBox.querySelector('.mail-open-link').href = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    previewBox.hidden = false;
    status.textContent = 'Prüfe den Inhalt. Erst der nächste Klick öffnet einen Entwurf im E-Mail-Programm; gesendet wird hier nichts.';
  }
  for (const kind of ['feedback', 'material']) {
    $(`#${kind}-form`).addEventListener('input', () => { $(`#${kind}-preview`).hidden = true; });
    $(`#${kind}-open-mail`).addEventListener('click', () => {
      $(`#${kind}-status`).textContent = 'Ein E-Mail-Entwurf sollte sich öffnen. Prüfe Empfänger und Inhalt im Mailprogramm und sende selbst. Anhänge dort bei Bedarf manuell hinzufügen.';
    });
  }
  $('#feedback-profile').addEventListener('change', () => {
    clearGuideFeedbackReference();
    const gymnasium = $('#feedback-profile').value === 'Gymnasium';
    feedbackTopic.disabled = !gymnasium;
    if (!gymnasium) feedbackTopic.value = '';
  });
  $('#feedback-form').addEventListener('submit', event => {
    event.preventDefault();
    clearGuideFeedbackReference();
    const conclusion = $('#feedback-conclusion').value.trim();
    const error = $('#feedback-error').value.trim();
    const wish = $('#feedback-wish').value.trim();
    const selectedTopic = $('#feedback-profile').value === 'Gymnasium' ? allowedFeedbackTopic(feedbackTopic.value) : null;
    const reference = selectedTopic ? `${subjectById.get(selectedTopic.subjectId).name} · ${selectedTopic.title} (${levelLabel(selectedTopic)})` : 'Kein Thema gewählt';
    if (![conclusion, error, wish].some(Boolean)) { $('#feedback-status').textContent = 'Bitte mindestens ein Textfeld ausfüllen.'; return; }
    const subject = `Lotte & Lea: ${$('#feedback-type').value}`;
    const body = `Feedback zur Lotte-&-Lea-App\n\nSchulart/Bereich: ${$('#feedback-profile').value || 'nicht angegeben'}\nArt: ${$('#feedback-type').value}\nApp-Bereich: ${$('#feedback-area').value || 'nicht angegeben'}\nFach/Thema: ${reference}\nAufgabe/Stelle: ${$('#feedback-task').value.trim() || 'nicht angegeben'}\nGerät/Browser: ${$('#feedback-device').value.trim() || 'nicht angegeben'}\n\nFazit:\n${conclusion || '—'}\n\nBeschreibung:\n${error || '—'}\n\nErwartetes Verhalten oder Vorschlag:\n${wish || '—'}\n\nLernantworten und Anhänge werden nicht automatisch übernommen.`;
    prepareDraft('feedback', subject, body);
  });
  $('#material-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!$('#material-form').reportValidity()) return;
    const body = `Fehlende Unterrichtsinformation für Lotte & Lea\n\nSchulart: ${$('#material-profile').value || 'nicht angegeben'}\nFach: ${$('#material-subject').value.trim()}\nThema: ${$('#material-topic').value.trim()}\nWelche Information fehlt:\n${$('#material-missing').value.trim()}\n\nBereits bekannt:\n${$('#material-known').value.trim() || '—'}\n\nHilfreiche Ergänzung:\n${$('#material-use').value.trim() || '—'}\n\nFreiwilliger Hinweis:\n${$('#material-note').value.trim() || '—'}\n\nFotos oder Arbeitsblätter nur bei Bedarf im E-Mail-Programm selbst anhängen.`;
    prepareDraft('material', 'Lotte & Lea: Unterrichtsinformation fehlt', body);
  });

  selectSchoolType(activeSchoolType);
})();
