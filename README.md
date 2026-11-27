# TaskFlow — Project & Task Management Dashboard

TaskFlow is a responsive Project Management Dashboard built with HTML, CSS, Vanilla JavaScript, Node.js, Express.js, MongoDB, Mongoose, `bcrypt`, and session-based authentication.

## Project Structure

```text
taskflow/
├── server.js                  # Express server, session auth, route protection, MongoDB connection
├── .env.example               # Environment variable template (PORT, MONGODB_URI, SESSION_SECRET)
├── package.json
├── models/
│   ├── User.js                # User schema with bcrypt password hashing
│   ├── Project.js             # Project schema (name, description, deadline, status, owner)
│   └── Task.js                # Task schema (title, description, dueDate, priority, status, projectId, owner)
├── middleware/
│   └── auth.js                # Session auth guards for pages and REST APIs
├── routes/
│   ├── auth.js                # /api/auth (register, login, logout, me)
│   ├── projects.js            # /api/projects (CRUD scoped to authenticated user)
│   └── tasks.js               # /api/tasks (CRUD + Kanban status PATCH scoped to user)
├── login.html                 # Login page
├── signup.html                # Registration page
├── index.html                 # Protected dashboard (Tasks, Projects, Kanban Board)
├── css/
│   └── styles.css             # Responsive dashboard, auth, projects, and Kanban styles
├── js/
│   ├── icons.js               # Offline-safe inline SVG icon registry
│   ├── storage.js             # Sidebar UI collapse preference helper
│   ├── state.js               # Validation, filtering, sorting, and statistics logic
│   ├── api.js                 # REST API fetch client
│   ├── ui.js                  # DOM rendering for Dashboard, Projects, Kanban, modals, toasts
│   ├── app.js                 # Dashboard controller
│   └── auth.js                # Login & signup form controller
└── tests/
    ├── taskflow.test.js       # State, validation, stats, and filter tests
    ├── ui-integration.test.js # HTML/CSS/JS integrity and UI rendering tests
    └── api-integration.test.js # End-to-end Express + MongoDB + Auth + CRUD tests
```

## How to Run Locally

1. **Ensure MongoDB is running** (default URI: `mongodb://127.0.0.1:27017/taskflow`):
   - Local MongoDB service, **or**
   - Docker:
     ```bash
     docker run -d --name taskflow-mongo -p 27017:27017 mongo:7
     ```
   - Or set `MONGODB_URI` in a `.env` file (see `.env.example`).

2. **Install dependencies** (if not already installed):
   ```bash
   npm install
   ```

3. **Start the server** (if port `8080` is currently running the old static HTTP server, stop that process first):
   ```bash
   npm start
   ```

4. **Open in your browser**:
   Visit `http://localhost:8080` (unauthenticated visitors are redirected to `/login`, where you can create a new account at `/signup`).

## Running Tests

```bash
npm test
```
