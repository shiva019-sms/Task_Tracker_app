document.addEventListener('DOMContentLoaded', init);

const state = {
    currentDate: new Date(),
    selectedDate: new Date(),
    // Tasks are now a flat array of objects matching the DynamoDB schema
    tasks: JSON.parse(localStorage.getItem('glassTodoTasks')) || [],
    theme: localStorage.getItem('glassTodoTheme') || 'light',
    editingTaskId: null // Track if we are editing a task
};

const DOM = {
    themeToggle: document.getElementById('theme-toggle'),
    themeIcon: document.querySelector('#theme-toggle span'),
    calendarGrid: document.getElementById('calendar-grid'),
    currentMonthYear: document.getElementById('current-month-year'),
    prevMonthBtn: document.getElementById('prev-month'),
    nextMonthBtn: document.getElementById('next-month'),
    selectedDateDisplay: document.getElementById('selected-date-display'),
    taskCount: document.getElementById('task-count'),
    tasksList: document.getElementById('tasks-list'),
    addTaskBtn: document.getElementById('add-task-btn'),
    modal: document.getElementById('task-modal'),
    modalTitle: document.querySelector('#task-modal h2'),
    modalSaveBtn: document.querySelector('#task-modal button[type="submit"]'),
    closeModalBtn: document.getElementById('close-modal'),
    taskForm: document.getElementById('task-form'),
    inputs: {
        title: document.getElementById('task-title'),
        desc: document.getElementById('task-desc'),
        colors: document.getElementsByName('task-color')
    }
};

function init() {
    // Check if we need to migrate old data (Object) to new data (Array)
    if (state.tasks && !Array.isArray(state.tasks)) {
        console.log("Migrating old data format...");
        const newTasks = [];
        for (const [dateKey, tasks] of Object.entries(state.tasks)) {
            tasks.forEach(task => {
                newTasks.push({
                    task_id: generateUUID(),
                    user_id: 'user_local',
                    task_name: task.title,
                    description: task.desc,
                    status: task.status,
                    created_at: task.createdAt || new Date().toISOString(),
                    deadline: dateKey,
                    color: task.color
                });
            });
        }
        state.tasks = newTasks;
        saveTasks();
    }

    // Apply Theme
    applyTheme(state.theme);

    // Listeners
    DOM.themeToggle.addEventListener('click', toggleTheme);
    DOM.prevMonthBtn.addEventListener('click', () => changeMonth(-1));
    DOM.nextMonthBtn.addEventListener('click', () => changeMonth(1));
    DOM.addTaskBtn.addEventListener('click', () => openModal()); // Add mode
    DOM.closeModalBtn.addEventListener('click', closeModal);
    DOM.modal.addEventListener('click', (e) => {
        if (e.target === DOM.modal) closeModal();
    });
    DOM.taskForm.addEventListener('submit', handleTaskSubmit);

    // Initial Render
    renderCalendar();
    selectDate(new Date()); // Select today by default
}

/* Theme Logic */
function toggleTheme() {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    localStorage.setItem('glassTodoTheme', state.theme);
    applyTheme(state.theme);
}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    DOM.themeIcon.textContent = theme === 'light' ? 'dark_mode' : 'light_mode';
}

/* Calendar Logic */
function renderCalendar() {
    const year = state.currentDate.getFullYear();
    const month = state.currentDate.getMonth();

    DOM.currentMonthYear.textContent = new Date(year, month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const firstDayIndex = new Date(year, month, 1).getDay();
    const lastDay = new Date(year, month + 1, 0).getDate();

    DOM.calendarGrid.innerHTML = '';

    // Empty cells for days before start of month
    for (let i = 0; i < firstDayIndex; i++) {
        const emptyDiv = document.createElement('div');
        emptyDiv.classList.add('calendar-day', 'empty');
        DOM.calendarGrid.appendChild(emptyDiv);
    }

    // Days of month
    for (let i = 1; i <= lastDay; i++) {
        const dayDiv = document.createElement('div');
        dayDiv.classList.add('calendar-day');
        dayDiv.textContent = i;

        const currentIterDate = new Date(year, month, i);
        const dateStr = getFormattedDateKey(currentIterDate);

        // Check for today
        const today = new Date();
        if (i === today.getDate() && month === today.getMonth() && year === today.getFullYear()) {
            dayDiv.classList.add('today');
        }

        // Check for selected
        if (dateStr === getFormattedDateKey(state.selectedDate)) {
            dayDiv.classList.add('selected');
        }

        // Check for tasks
        // Filter tasks for this specific date
        const hasTasks = state.tasks.some(task => task.deadline === dateStr);
        if (hasTasks) {
            const dot = document.createElement('div');
            dot.classList.add('has-tasks-dot');
            dayDiv.appendChild(dot);
        }

        dayDiv.addEventListener('click', () => selectDate(new Date(year, month, i)));
        DOM.calendarGrid.appendChild(dayDiv);
    }
}

function changeMonth(delta) {
    state.currentDate.setMonth(state.currentDate.getMonth() + delta);
    renderCalendar();
}

function selectDate(date) {
    state.selectedDate = date;

    // Update header display
    const options = { weekday: 'long', month: 'short', day: 'numeric' };
    DOM.selectedDateDisplay.textContent = date.toLocaleDateString('en-US', options);

    // Re-render calendar to highlight selected
    renderCalendar();
    // Render tasks for this date
    renderTasks();
}

function getFormattedDateKey(date) {
    // Returns YYYY-MM-DD
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

/* Task Logic */
function renderTasks() {
    const dateKey = getFormattedDateKey(state.selectedDate);
    // Filter the flat array for tasks matching the selected date
    const tasks = state.tasks.filter(task => task.deadline === dateKey);

    DOM.taskCount.textContent = `${tasks.length} Task${tasks.length !== 1 ? 's' : ''}`;
    DOM.tasksList.innerHTML = '';

    if (tasks.length === 0) {
        DOM.tasksList.innerHTML = `
            <div class="empty-state">
                <span class="material-icons-round">event_note</span>
                <p>No tasks for this day</p>
            </div>
        `;
        return;
    }

    tasks.forEach((task) => {
        const isCompleted = task.status === 'completed';
        const uniqueId = task.task_id;

        const statusBadge = isCompleted
            ? `<span class="status-badge completed">Completed</span>`
            : `<span class="status-badge pending">Pending</span>`;

        const card = document.createElement('div');
        // Fallback color if not present in old data, though we re-init
        const taskColor = task.color || 'blue';
        card.classList.add('task-card', `color-${taskColor}`);
        if (isCompleted) card.classList.add('completed');

        card.innerHTML = `
            <div class="task-info">
                <div class="task-header">
                    <div class="task-title">${task.task_name}</div>
                    ${statusBadge}
                </div>
                ${task.description ? `<div class="task-description">${task.description}</div>` : ''}
            </div>
            <div class="task-actions">
                <button class="action-btn edit-btn" 
                        onclick="editTask('${uniqueId}')"
                        title="Edit Task">
                    <span class="material-icons-round">edit</span>
                </button>
                <button class="action-btn ${isCompleted ? 'undo-btn' : 'complete-btn'}" 
                        onclick="toggleTaskStatus('${uniqueId}')" 
                        title="${isCompleted ? 'Mark as Pending' : 'Mark as Completed'}">
                    <span class="material-icons-round">${isCompleted ? 'undo' : 'check'}</span>
                </button>
                <button class="action-btn delete-btn" onclick="deleteTask('${uniqueId}')" title="Delete Task">
                    <span class="material-icons-round">delete</span>
                </button>
            </div>
        `;

        // Expand on click (exclude button interaction)
        card.addEventListener('click', (e) => {
            if (!e.target.closest('button')) {
                card.classList.toggle('expanded');
            }
        });

        DOM.tasksList.appendChild(card);
    });
}

function handleTaskSubmit(e) {
    e.preventDefault();

    const title = DOM.inputs.title.value;
    const desc = DOM.inputs.desc.value;
    let color = 'blue';

    for (const radio of DOM.inputs.colors) {
        if (radio.checked) {
            color = radio.value;
            break;
        }
    }

    const dateKey = getFormattedDateKey(state.selectedDate);

    if (state.editingTaskId) {
        // UPDATE Existing Task
        const taskIndex = state.tasks.findIndex(t => t.task_id === state.editingTaskId);
        if (taskIndex !== -1) {
            state.tasks[taskIndex] = {
                ...state.tasks[taskIndex],
                task_name: title,
                description: desc,
                color: color
            };
        }
    } else {
        // CREATE New Task
        const newTask = {
            task_id: generateUUID(),
            user_id: 'user_local', // Placeholder for Cognito ID
            task_name: title,
            description: desc,
            status: 'pending',
            created_at: new Date().toISOString(),
            deadline: dateKey, // Store the date this task belongs to
            color: color
        };
        state.tasks.push(newTask);
    }

    saveTasks();
    renderTasks();
    renderCalendar(); // To update dots
    closeModal();
}

/* Global Scope for Actions */
window.deleteTask = function (id) {
    if (!confirm("Are you sure you want to delete this task?")) return;

    // Filter out the task with this ID
    state.tasks = state.tasks.filter(t => t.task_id !== id);

    saveTasks();
    renderTasks();
    renderCalendar();
};

window.toggleTaskStatus = function (id) {
    const task = state.tasks.find(t => t.task_id === id);
    if (task) {
        task.status = task.status === 'completed' ? 'pending' : 'completed';
        saveTasks();
        renderTasks();
    }
};

window.editTask = function (id) {
    const task = state.tasks.find(t => t.task_id === id);
    if (!task) return;

    state.editingTaskId = id;

    // Populate form
    DOM.inputs.title.value = task.task_name;
    DOM.inputs.desc.value = task.description || '';

    // Select color
    const color = task.color || 'blue';
    const radio = document.querySelector(`input[name="task-color"][value="${color}"]`);
    if (radio) radio.checked = true;

    openModal(true); // true = edit mode
};

function saveTasks() {
    localStorage.setItem('glassTodoTasks', JSON.stringify(state.tasks));
}

/* Modal Logic */
function openModal(isEdit = false) {
    DOM.modal.classList.add('active');

    // Wait for the modal title/btn to be available if they weren't in init (init should grab them)
    // Re-query just in case
    const modalTitle = document.querySelector('#task-modal h2');
    const modalSaveBtn = document.querySelector('#task-modal button[type="submit"]');

    if (isEdit) {
        if (modalTitle) modalTitle.textContent = 'Edit Task';
        if (modalSaveBtn) modalSaveBtn.textContent = 'Update Task';
    } else {
        state.editingTaskId = null; // Reset edit ID
        DOM.taskForm.reset();
        if (modalTitle) modalTitle.textContent = 'Add New Task';
        if (modalSaveBtn) modalSaveBtn.textContent = 'Save Task';
    }

    DOM.inputs.title.focus();
}

function closeModal() {
    DOM.modal.classList.remove('active');
    state.editingTaskId = null;
}
