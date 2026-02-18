/**
 * NMT Mathematics Trainer - Single Page Application
 * Loads data via fetch, handles topic selection, test flow, timer, and results
 */

(function () {
  'use strict';

  let questionsData = null;
  let currentTopic = null;
  let testQuestions = [];
  let currentQuestionIndex = 0;
  let score = 0;
  let timerInterval = null;
  let startTime = null;
  let answered = false;
  let answers = []; // [{ selectedIndex: number|null }]
  let progressState = {}; // { [topicId]: { [difficultyType]: { completed, total } } }
  let currentDifficulty = null; // 'Easy' | 'Medium' | 'Hard'
  let correctStreak = 0; // послідовні правильні відповіді в межах поточного тесту
  let streakToastTimeout = null;

  const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
  const DIFFICULTY_LABELS = {
    Easy: 'Легкий рівень',
    Medium: 'Середній рівень',
    Hard: 'Складний рівень',
  };

  const ACHIEVEMENTS = [
    {
      id: 'Sprinter',
      name: 'Спринтер',
      emoji: '⚡',
      description: 'Пройдіть будь-який тест менш ніж за 45 секунд.',
      criteria: 'Завершити тест швидше ніж за 45 секунд.',
    },
    {
      id: 'Hard Master',
      name: 'Майстер складності',
      emoji: '🔥',
      description: 'Доведіть, що вам під силу складні завдання.',
      criteria: 'Виконати 3 складні тести без жодної помилки.',
    },
    {
      id: 'Start',
      name: 'Старт',
      emoji: '⭐',
      description: 'Перший крок до успіху на НМТ.',
      criteria: 'Пройти свій перший тест.',
    },
    {
      id: 'Ten',
      name: 'Десятка',
      emoji: '🏆',
      description: 'Значна віха — 10 завершених тестів.',
      criteria: 'Пройти 10 тестів загалом.',
    },
  ];

  const VIEWS = {
    home: document.getElementById('homeView'),
    topic: document.getElementById('topicView'),
    test: document.getElementById('testView'),
    results: document.getElementById('resultsView'),
  };

  const ELEMENTS = {
    topicsGrid: document.getElementById('topicsGrid'),
    achievementsGrid: document.getElementById('achievementsGrid'),
    awardModal: document.getElementById('awardModal'),
    awardModalName: document.getElementById('awardModalName'),
    awardModalEmoji: document.getElementById('awardModalEmoji'),
    awardModalClose: document.getElementById('awardModalClose'),
    awardModalBackdrop: document.getElementById('awardModalBackdrop'),
    achievementDetailsModal: document.getElementById('achievementDetailsModal'),
    achievementDetailsEmoji: document.getElementById('achievementDetailsEmoji'),
    achievementDetailsName: document.getElementById('achievementDetailsName'),
    achievementDetailsDescription: document.getElementById('achievementDetailsDescription'),
    achievementDetailsCriteria: document.getElementById('achievementDetailsCriteria'),
    achievementDetailsClose: document.getElementById('achievementDetailsClose'),
    achievementDetailsBackdrop: document.getElementById('achievementDetailsBackdrop'),
    progressBar: document.getElementById('progressBar'),
    backToTopicsBtn: document.getElementById('backToTopicsBtn'),
    topicSelectTitle: document.getElementById('topicSelectTitle'),
    difficultyContainer: document.getElementById('difficultyContainer'),
    topicProgressBar: document.getElementById('topicProgressBar'),
    topicProgressLabel: document.getElementById('topicProgressLabel'),
    easyProgressBadge: document.getElementById('easyProgressBadge'),
    mediumProgressBadge: document.getElementById('mediumProgressBadge'),
    hardProgressBadge: document.getElementById('hardProgressBadge'),
    topicTitle: document.getElementById('topicTitle'),
    timer: document.getElementById('timer'),
    exitBtn: document.getElementById('exitBtn'),
    questionNav: document.getElementById('questionNav'),
    streakToast: document.getElementById('streakToast'),
    streakToastText: document.getElementById('streakToastText'),
    questionText: document.getElementById('questionText'),
    optionsContainer: document.getElementById('optionsContainer'),
    explanationBlock: document.getElementById('explanationBlock'),
    explanationText: document.getElementById('explanationText'),
    nextButtonContainer: document.getElementById('nextButtonContainer'),
    nextBtn: document.getElementById('nextBtn'),
    finishButtonContainer: document.getElementById('finishButtonContainer'),
    finishBtn: document.getElementById('finishBtn'),
    scoreDisplay: document.getElementById('scoreDisplay'),
    timeDisplay: document.getElementById('timeDisplay'),
    errorsSection: document.getElementById('errorsSection'),
    errorsList: document.getElementById('errorsList'),
    returnBtn: document.getElementById('returnBtn'),
    loadingOverlay: document.getElementById('loadingOverlay'),
    errorOverlay: document.getElementById('errorOverlay'),
    errorMessage: document.getElementById('errorMessage'),
    retryBtn: document.getElementById('retryBtn'),
  };

  function showView(viewName) {
    Object.keys(VIEWS).forEach((key) => {
      const el = VIEWS[key];
      if (!el) return;
      const isActive = key === viewName;

      el.classList.toggle('is-hidden', !isActive);

      if (isActive) {
        // Restart fade-in animation on view switch
        el.classList.remove('fade-in');
        // Force reflow so animation restarts consistently
        void el.offsetWidth;
        el.classList.add('fade-in');
      } else {
        el.classList.remove('fade-in');
      }
    });

    // Ensure user lands at top of the new view
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (viewName === 'home') {
      renderAchievements();
    }
  }

  function getQuestionsForTopic(topic) {
    const levels = topic.levels || [];
    const easy = levels.find((l) => l.type === 'Easy');
    const medium = levels.find((l) => l.type === 'Medium');
    const hard = levels.find((l) => l.type === 'Hard');

    return {
      Easy: easy ? easy.questions || [] : [],
      Medium: medium ? medium.questions || [] : [],
      Hard: hard ? hard.questions || [] : [],
    };
  }

  function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function startTimer() {
    startTime = Date.now();
    ELEMENTS.timer.textContent = '00:00';
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      ELEMENTS.timer.textContent = formatTime(Date.now() - startTime);
    }, 1000);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function updateProgressBar(percent) {
    ELEMENTS.progressBar.style.width = `${percent}%`;
  }

  function getAnsweredCount() {
    return answers.filter((a) => a && a.selectedIndex !== null && a.selectedIndex !== undefined).length;
  }

  function syncProgressBarToAnswers() {
    const total = testQuestions.length || 5;
    const answeredCount = getAnsweredCount();
    const percent = total ? (answeredCount / total) * 100 : 0;
    // Оновлюємо лише глобальний тонкий прогрес
    updateProgressBar(percent);
  }

  function loadProgressFromStorage() {
    try {
      const raw = localStorage.getItem('nmtProgress');
      progressState = raw ? JSON.parse(raw) : {};
    } catch {
      progressState = {};
    }
  }

  function saveProgressToStorage() {
    try {
      localStorage.setItem('nmtProgress', JSON.stringify(progressState));
    } catch {
      // ignore
    }
  }

  function getAchievements() {
    try {
      const raw = localStorage.getItem('nmtAchievements');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveAchievements(arr) {
    try {
      localStorage.setItem('nmtAchievements', JSON.stringify(arr));
    } catch {
      // ignore
    }
  }

  function getTotalCompletedTests() {
    try {
      const raw = localStorage.getItem('totalCompletedTests');
      return raw ? parseInt(raw, 10) || 0 : 0;
    } catch {
      return 0;
    }
  }

  function setTotalCompletedTests(n) {
    try {
      localStorage.setItem('totalCompletedTests', String(n));
    } catch {
      // ignore
    }
  }

  function getHardTestsCompleted() {
    try {
      const raw = localStorage.getItem('hardTestsCompleted');
      return raw ? parseInt(raw, 10) || 0 : 0;
    } catch {
      return 0;
    }
  }

  function setHardTestsCompleted(n) {
    try {
      localStorage.setItem('hardTestsCompleted', String(n));
    } catch {
      // ignore
    }
  }

  function checkAndAwardAchievements(elapsedMs) {
    const total = getTotalCompletedTests();
    const hardCount = getHardTestsCompleted();
    const earned = getAchievements();
    const newlyEarned = [];

    const checks = [
      { id: 'Sprinter', cond: elapsedMs < 45000 },
      { id: 'Hard Master', cond: hardCount >= 3 },
      { id: 'Start', cond: total >= 1 },
      { id: 'Ten', cond: total >= 10 },
    ];

    checks.forEach(({ id, cond }) => {
      if (cond && !earned.includes(id)) {
        earned.push(id);
        newlyEarned.push(id);
      }
    });

    if (newlyEarned.length) saveAchievements(earned);
    return newlyEarned;
  }

  function showAchievementDetails(achievementId) {
    const a = ACHIEVEMENTS.find((x) => x.id === achievementId);
    if (!a || !ELEMENTS.achievementDetailsModal) return;
    if (ELEMENTS.achievementDetailsEmoji) ELEMENTS.achievementDetailsEmoji.textContent = a.emoji;
    if (ELEMENTS.achievementDetailsName) ELEMENTS.achievementDetailsName.textContent = a.name;
    if (ELEMENTS.achievementDetailsDescription) ELEMENTS.achievementDetailsDescription.textContent = a.description;
    if (ELEMENTS.achievementDetailsCriteria) ELEMENTS.achievementDetailsCriteria.textContent = a.criteria;
    ELEMENTS.achievementDetailsModal.classList.remove('hidden');
  }

  function hideAchievementDetails() {
    if (ELEMENTS.achievementDetailsModal) ELEMENTS.achievementDetailsModal.classList.add('hidden');
  }

  function renderAchievements() {
    if (!ELEMENTS.achievementsGrid) return;
    const earned = getAchievements();

    ELEMENTS.achievementsGrid.innerHTML = '';
    ACHIEVEMENTS.forEach((a) => {
      const has = earned.includes(a.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.dataset.achievementId = a.id;
      card.className =
        has
          ? 'flex flex-col items-center justify-center p-4 rounded-xl border-2 border-amber-400 bg-amber-50/80 shadow-md hover:bg-amber-50 transition-colors cursor-pointer text-left'
          : 'flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200 bg-slate-100/50 opacity-50 hover:opacity-70 transition-opacity cursor-pointer text-left';
      card.innerHTML = `
        <span class="text-2xl mb-2">${a.emoji}</span>
        <span class="text-sm font-semibold text-slate-800 text-center">${a.name}</span>
      `;
      card.addEventListener('click', () => showAchievementDetails(a.id));
      ELEMENTS.achievementsGrid.appendChild(card);
    });
  }

  function showAwardModal(newlyEarned) {
    if (!newlyEarned.length || !ELEMENTS.awardModal) return;
    const names = newlyEarned
      .map((id) => ACHIEVEMENTS.find((a) => a.id === id))
      .filter(Boolean)
      .map((a) => `${a.emoji} ${a.name}`);
    const first = ACHIEVEMENTS.find((a) => a.id === newlyEarned[0]);
    ELEMENTS.awardModalName.textContent = names.join(', ');
    ELEMENTS.awardModalEmoji.textContent = first ? first.emoji : '🏆';
    ELEMENTS.awardModal.classList.remove('hidden');
  }

  function hideAwardModal() {
    if (ELEMENTS.awardModal) ELEMENTS.awardModal.classList.add('hidden');
  }

  function ensureTopicProgress(topic) {
    if (!topic) return;
    const byDiff = getQuestionsForTopic(topic);
    if (!progressState[topic.id]) {
      progressState[topic.id] = {};
    }
    const topicProg = progressState[topic.id];

    DIFFICULTIES.forEach((diff) => {
      const total = (byDiff[diff] || []).length;
      if (!topicProg[diff]) {
        topicProg[diff] = { completed: 0, total };
      } else {
        topicProg[diff].total = total;
        if (topicProg[diff].completed > total) {
          topicProg[diff].completed = total;
        }
      }
    });
  }

  function updateDifficultyProgressUI() {
    if (!currentTopic) return;
    ensureTopicProgress(currentTopic);
    const topicProg = progressState[currentTopic.id] || {};

    const easy = topicProg.Easy || { completed: 0, total: 0 };
    const medium = topicProg.Medium || { completed: 0, total: 0 };
    const hard = topicProg.Hard || { completed: 0, total: 0 };

    if (ELEMENTS.easyProgressBadge) {
      ELEMENTS.easyProgressBadge.textContent = `${easy.completed} / ${easy.total}`;
    }
    if (ELEMENTS.mediumProgressBadge) {
      ELEMENTS.mediumProgressBadge.textContent = `${medium.completed} / ${medium.total}`;
    }
    if (ELEMENTS.hardProgressBadge) {
      ELEMENTS.hardProgressBadge.textContent = `${hard.completed} / ${hard.total}`;
    }

    // Загальний прогрес за темою (сума всіх рівнів)
    const totalCompleted = easy.completed + medium.completed + hard.completed;
    const totalQuestions = easy.total + medium.total + hard.total;
    const topicPercent = totalQuestions ? (totalCompleted / totalQuestions) * 100 : 0;

    if (ELEMENTS.topicProgressLabel) {
      ELEMENTS.topicProgressLabel.textContent = `${totalCompleted} / ${totalQuestions}`;
    }
    if (ELEMENTS.topicProgressBar) {
      ELEMENTS.topicProgressBar.style.width = `${Math.min(100, topicPercent)}%`;
    }
  }

  function renderQuestionNav() {
    if (!ELEMENTS.questionNav) return;
    const total = testQuestions.length;
    ELEMENTS.questionNav.innerHTML = '';

    for (let i = 0; i < total; i++) {
      const isAnswered = answers[i] && answers[i].selectedIndex !== null && answers[i].selectedIndex !== undefined;
      const isCurrent = i === currentQuestionIndex;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = String(i + 1);

      const base =
        'w-10 h-10 rounded-xl font-semibold transition-all border flex items-center justify-center';
      const answeredCls = 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700';
      const unansweredCls = 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50';
      const currentRing = 'ring-2 ring-emerald-300 ring-offset-2';

      btn.className = `${base} ${isAnswered ? answeredCls : unansweredCls} ${isCurrent ? currentRing : ''}`;
      btn.addEventListener('click', () => {
        currentQuestionIndex = i;
        renderQuestion();
      });
      ELEMENTS.questionNav.appendChild(btn);
    }
  }

  function createTopicCard(topic) {
    const card = document.createElement('button');
    card.className =
      'flex items-center justify-between p-5 bg-white rounded-xl shadow-md hover:shadow-lg hover:bg-emerald-50 border border-slate-100 hover:border-emerald-200 transition-all duration-300 text-left group';
    card.dataset.topicId = topic.id;
    card.innerHTML = `
      <span class="font-semibold text-slate-800 group-hover:text-emerald-700 transition-colors">${topic.title}</span>
      <svg class="w-5 h-5 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-1 transition-all duration-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path>
      </svg>
    `;
    return card;
  }

  function renderTopicCards() {
    if (!questionsData || !questionsData.topics) return;
    ELEMENTS.topicsGrid.innerHTML = '';
    questionsData.topics.forEach((topic) => {
      const card = createTopicCard(topic);
      card.addEventListener('click', () => openTopic(topic));
      ELEMENTS.topicsGrid.appendChild(card);
    });
  }

  function openTopic(topic) {
    currentTopic = topic;
    currentDifficulty = null;
    if (ELEMENTS.topicSelectTitle) ELEMENTS.topicSelectTitle.textContent = topic.title;

    // Ensure difficulty selection is visible
    if (ELEMENTS.difficultyContainer) ELEMENTS.difficultyContainer.classList.remove('is-hidden');

    updateDifficultyProgressUI();
    showView('topic');
  }

  function startTestForDifficulty(topic, difficulty) {
    currentTopic = topic;
    currentDifficulty = difficulty;

    const byDiff = getQuestionsForTopic(topic);
    testQuestions = byDiff[difficulty] || [];

    currentQuestionIndex = 0;
    score = 0;
    answered = false;
    correctStreak = 0;
    answers = testQuestions.map(() => ({ selectedIndex: null }));
    updateProgressBar(0);
    startTimer();
    showView('test');
    ELEMENTS.topicTitle.textContent = topic.title;
    renderQuestion();
  }

  function getOptionClasses(isCorrect, isSelected, isAnswered) {
    const base =
      'w-full text-left px-6 py-4 rounded-xl font-medium transition-all duration-200 border-2';
    if (!isAnswered) {
      return `${base} bg-white border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 cursor-pointer`;
    }
    if (isCorrect) {
      return `${base} bg-emerald-100 border-emerald-500 text-emerald-800 cursor-default`;
    }
    if (isSelected && !isCorrect) {
      return `${base} bg-red-100 border-red-500 text-red-800 cursor-default`;
    }
    return `${base} bg-slate-50 border-slate-200 text-slate-500 cursor-default opacity-75`;
  }

  function renderQuestion() {
    const q = testQuestions[currentQuestionIndex];
    if (!q) {
      finishTest();
      return;
    }

    const stored = answers[currentQuestionIndex] || { selectedIndex: null };
    const hasAnswer = stored.selectedIndex !== null && stored.selectedIndex !== undefined;
    answered = hasAnswer;

    ELEMENTS.questionText.textContent = q.text;
    ELEMENTS.optionsContainer.innerHTML = '';
    ELEMENTS.explanationBlock.classList.add('hidden');
    if (ELEMENTS.streakToast) ELEMENTS.streakToast.classList.add('hidden');
    if (streakToastTimeout) {
      clearTimeout(streakToastTimeout);
      streakToastTimeout = null;
    }
    ELEMENTS.nextButtonContainer.classList.add('hidden');
    ELEMENTS.finishButtonContainer.classList.add('hidden');

    renderQuestionNav();
    syncProgressBarToAnswers();

    q.options.forEach((option, index) => {
      const btn = document.createElement('button');
      const selectedIndex = stored.selectedIndex;
      const isAnswered = hasAnswer;
      const isSelected = isAnswered ? index === selectedIndex : false;
      btn.className = getOptionClasses(index === q.correct, isSelected, isAnswered);
      btn.textContent = option;
      btn.dataset.index = index;
      btn.disabled = isAnswered;
      if (!isAnswered) {
        btn.addEventListener('click', () => handleAnswer(index, q));
      }
      ELEMENTS.optionsContainer.appendChild(btn);
    });

    if (hasAnswer) {
      ELEMENTS.explanationText.textContent = q.explanation;
      ELEMENTS.explanationBlock.classList.remove('hidden');
      const isLastQuestion = currentQuestionIndex >= testQuestions.length - 1;
      if (!isLastQuestion) {
        ELEMENTS.nextButtonContainer.classList.remove('hidden');
      }
    }

    if (getAnsweredCount() === testQuestions.length) {
      ELEMENTS.finishButtonContainer.classList.remove('hidden');
    }
  }

  function handleAnswer(selectedIndex, question) {
    if (answered) return;
    answered = true;

    const correctIndex = question.correct;
    const isCorrect = selectedIndex === correctIndex;
    if (isCorrect) {
      score++;
      correctStreak++;
    } else {
      correctStreak = 0;
    }

    answers[currentQuestionIndex] = { selectedIndex };

    const options = ELEMENTS.optionsContainer.querySelectorAll('button');
    options.forEach((opt, idx) => {
      opt.disabled = true;
      opt.className = getOptionClasses(idx === correctIndex, idx === selectedIndex, true);
    });

    ELEMENTS.explanationText.textContent = question.explanation;
    ELEMENTS.explanationBlock.classList.remove('hidden');
    ELEMENTS.explanationBlock.classList.add('fade-in');

    if (correctStreak >= 2 && ELEMENTS.streakToast && ELEMENTS.streakToastText) {
      if (streakToastTimeout) clearTimeout(streakToastTimeout);
      const word = correctStreak >= 5 ? 'тестів' : 'тести';
      const phrase = correctStreak === 2 ? 'підряд' : 'правильно';
      ELEMENTS.streakToastText.textContent =
        correctStreak === 2 ? '2 тести підряд!' : `${correctStreak} ${word} ${phrase}!`;
      ELEMENTS.streakToast.classList.remove('hidden');
      ELEMENTS.streakToast.classList.add('fade-in');
      streakToastTimeout = setTimeout(() => {
        if (ELEMENTS.streakToast) ELEMENTS.streakToast.classList.add('hidden');
        streakToastTimeout = null;
      }, 2500);
    } else if (correctStreak < 2) {
      if (ELEMENTS.streakToast) ELEMENTS.streakToast.classList.add('hidden');
    }

    const isLastQuestion = currentQuestionIndex >= testQuestions.length - 1;
    if (!isLastQuestion) {
      ELEMENTS.nextButtonContainer.classList.remove('hidden');
      ELEMENTS.nextButtonContainer.classList.add('fade-in');
    }

    renderQuestionNav();
    syncProgressBarToAnswers();

    if (getAnsweredCount() === testQuestions.length) {
      ELEMENTS.finishButtonContainer.classList.remove('hidden');
      ELEMENTS.finishButtonContainer.classList.add('fade-in');
    }
  }

  function handleNextQuestion() {
    const total = testQuestions.length;
    if (!total) return;
    currentQuestionIndex++;
    if (currentQuestionIndex >= total) {
      finishTest();
    } else {
      renderQuestion();
    }
  }

  function renderErrorsOnResults() {
    if (!ELEMENTS.errorsSection || !ELEMENTS.errorsList) return;
    ELEMENTS.errorsList.innerHTML = '';

    const wrongItems = [];
    for (let i = 0; i < testQuestions.length; i++) {
      const q = testQuestions[i];
      const a = answers[i];
      if (!a || a.selectedIndex === null || a.selectedIndex === undefined) continue;
      if (a.selectedIndex !== q.correct) {
        wrongItems.push({
          index: i,
          question: q,
          selectedIndex: a.selectedIndex,
        });
      }
    }

    if (wrongItems.length === 0) {
      ELEMENTS.errorsSection.classList.add('hidden');
      return;
    }

    ELEMENTS.errorsSection.classList.remove('hidden');

    wrongItems.forEach((item) => {
      const q = item.question;
      const card = document.createElement('div');
      card.className = 'p-5 rounded-2xl border border-slate-200 bg-slate-50';

      const userAns = q.options[item.selectedIndex] ?? '—';
      const correctAns = q.options[q.correct] ?? '—';

      card.innerHTML = `
        <div class="font-semibold text-slate-800 mb-2">Питання ${item.index + 1}</div>
        <div class="text-slate-800 mb-3">${escapeHtml(q.text)}</div>
        <div class="grid gap-2 mb-3">
          <div class="text-red-700"><span class="font-semibold">Ваша відповідь:</span> ${escapeHtml(userAns)}</div>
          <div class="text-emerald-700"><span class="font-semibold">Правильна відповідь:</span> ${escapeHtml(correctAns)}</div>
        </div>
        <div class="bg-white rounded-xl p-4 border border-slate-200">
          <div class="font-semibold text-slate-700 mb-1">Пояснення</div>
          <div class="text-slate-600">${escapeHtml(q.explanation)}</div>
        </div>
      `;
      ELEMENTS.errorsList.appendChild(card);
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function finishTest() {
    stopTimer();
    const elapsed = Date.now() - startTime;
    ELEMENTS.scoreDisplay.textContent = `${score}/${testQuestions.length}`;
    ELEMENTS.timeDisplay.textContent = formatTime(elapsed);
    updateProgressBar(100);
    if (currentTopic && currentDifficulty) {
      ensureTopicProgress(currentTopic);
      const topicProg = progressState[currentTopic.id];
      const info = topicProg[currentDifficulty];
      const answeredCount = getAnsweredCount();
      info.completed = Math.min(info.total, Math.max(info.completed, answeredCount));
      saveProgressToStorage();
      updateDifficultyProgressUI();
    }

    const prevTotal = getTotalCompletedTests();
    const prevHard = getHardTestsCompleted();
    setTotalCompletedTests(prevTotal + 1);
    if (currentDifficulty === 'Hard' && score === testQuestions.length) {
      setHardTestsCompleted(prevHard + 1);
    }
    const newlyEarned = checkAndAwardAchievements(elapsed);

    renderErrorsOnResults();
    showView('results');
    renderAchievements();

    if (newlyEarned.length) {
      setTimeout(() => showAwardModal(newlyEarned), 400);
    }
  }

  function exitToTopic() {
    stopTimer();
    testQuestions = [];
    answers = [];
    currentQuestionIndex = 0;
    score = 0;
    answered = false;
    updateProgressBar(0);
    if (currentTopic) {
      openTopic(currentTopic);
    } else {
      showView('home');
    }
  }

  function resetTest() {
    stopTimer();
    currentTopic = null;
    currentDifficulty = null;
    testQuestions = [];
    answers = [];
    currentQuestionIndex = 0;
    score = 0;
    answered = false;
    updateProgressBar(0);
    showView('home');
  }

  function loadData() {
    ELEMENTS.loadingOverlay.classList.remove('hidden');
    ELEMENTS.errorOverlay.classList.add('hidden');

    fetch('questions.json')
      .then((res) => {
        if (!res.ok) throw new Error('Не вдалося завантажити дані');
        return res.json();
      })
      .then((data) => {
        questionsData = data;
        renderTopicCards();
        renderAchievements();
        ELEMENTS.loadingOverlay.classList.add('hidden');
      })
      .catch((err) => {
        ELEMENTS.loadingOverlay.classList.add('hidden');
        ELEMENTS.errorOverlay.classList.remove('hidden');
        ELEMENTS.errorMessage.textContent = err.message || 'Помилка завантаження даних';
      });
  }

  function init() {
    loadProgressFromStorage();
    loadData();
    ELEMENTS.nextBtn.addEventListener('click', handleNextQuestion);
    ELEMENTS.finishBtn.addEventListener('click', finishTest);
    ELEMENTS.returnBtn.addEventListener('click', resetTest);
    ELEMENTS.retryBtn.addEventListener('click', loadData);

    if (ELEMENTS.backToTopicsBtn) {
      ELEMENTS.backToTopicsBtn.addEventListener('click', () => showView('home'));
    }
    if (ELEMENTS.difficultyContainer) {
      const cards = ELEMENTS.difficultyContainer.querySelectorAll('.difficulty-card');
      cards.forEach((card) => {
        const diff = card.getAttribute('data-difficulty');
        card.addEventListener('click', () => {
          if (!currentTopic || !diff) return;
          startTestForDifficulty(currentTopic, diff);
        });
      });
    }
    if (ELEMENTS.exitBtn) {
      ELEMENTS.exitBtn.addEventListener('click', exitToTopic);
    }
    if (ELEMENTS.awardModalClose) {
      ELEMENTS.awardModalClose.addEventListener('click', hideAwardModal);
    }
    if (ELEMENTS.awardModalBackdrop) {
      ELEMENTS.awardModalBackdrop.addEventListener('click', hideAwardModal);
    }
    if (ELEMENTS.achievementDetailsClose) {
      ELEMENTS.achievementDetailsClose.addEventListener('click', hideAchievementDetails);
    }
    if (ELEMENTS.achievementDetailsBackdrop) {
      ELEMENTS.achievementDetailsBackdrop.addEventListener('click', hideAchievementDetails);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
