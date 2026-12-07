# Guruji AI
**Learn. Ask. Understand.**

### A Personalized Learning Platform for Students, Teachers & Parents

Guruji AI brings academic assistance, study material management, and interactive practice together in one learning environment.

Designed to support **students, teachers, and parents**, the platform provides role-based experiences that bring academic learning, teaching support, and educational engagement together.

**Study Material. Organized Learning. Contextual AI.**

Our goal is to make learning more accessible, structured, and personalized while supporting everyone involved in a student's educational journey.

---

## Core Features

### Student, Teacher & Parent Profiles
Dedicated account experiences with role-based access:
- **Students:** Personalized academic profiles with education board, class, medium, and learning preferences.
- **Teachers:** A dedicated learning workspace for academic assistance and practice activities.
- **Parents:** A dedicated account experience to access the platform's educational features.

### Ask Guruji
- Conversational academic doubt-solving.
- Clear, student-friendly explanations.
- Follow-up questions and chat history.
- Rename and delete conversations.
- Text and voice interaction.
- English, Hindi, and Marathi support.

### My Study Material
- Add and manage study resources, including supported text-based PDFs.
- Extract and store readable PDF content.
- Organize materials by class, subject, chapter, and topic.
- Search, filter, edit, and delete saved resources.
- Retrieve relevant content for contextual answers.

### Contextual Learning Assistance
Uses available academic information and relevant saved study material to make responses more relevant to the user's learning context.

### Practice & Quiz
- Subject and topic selection.
- Difficulty levels and question quantity.
- Practice activities and quizzes.
- Self-assessment.

### Multilingual Voice Interaction
Speech input and spoken responses in English, Hindi, and Marathi.

---

## Application Screenshots

### Student Profile

![Student Profile](docs/images/student-profile.png)

### Ask Guruji

![Ask Guruji](docs/images/ask-guruji.png)

### My Study Material

![My Study Material](docs/images/study-material.png)

### Practice & Quiz

![Practice and Quiz](docs/images/practice-quiz.png)

---

## Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| AI Providers | Google Gemini, OpenAI |
| PDF Processing | pypdf |
| Local Retrieval | Text extraction and relevance matching |
| Communication | REST, Streaming, WebSocket |
| Testing | Pytest and frontend testing tools |

## Architecture Overview

```text
       STUDENTS  |  TEACHERS  |  PARENTS
                      |
                      v
              REACT + TYPESCRIPT
                   FRONTEND
                      |
                      v
                FASTAPI BACKEND
                      |
          +-----------+-----------+
          |           |           |
          v           v           v
      PostgreSQL  AI Providers  Study Material
       Database   Gemini /       Processing
                  OpenAI             |
                                     v
                               Text Extraction
                                     |
                                     v
                               Local Retrieval
          |           |           |
          +-----------+-----------+
                      |
                      v
             PERSONALIZED LEARNING
```

The modular architecture separates the frontend, backend services, database, AI integration, and study material processing.

---

## Privacy & Data Management

- User authentication and role-based access.
- Separate user accounts and personal study libraries.
- Protected access to conversations and learning resources.
- Persistent database storage.
- External AI-provider usage where applicable.

Guruji AI currently runs as a local prototype. Additional security and infrastructure reviews are required before production deployment.

---

## Project Status

Guruji AI is a functional local prototype featuring:

- Role-based account workflows.
- AI provider integration.
- Chat and conversation management.
- Persistent Study Material library.
- Text-based PDF extraction and local retrieval.
- Practice and Quiz workflows.
- Multilingual voice interaction.

## Future Scope

- **Document OCR:** Support for scanned PDFs and image-based study materials.
- **Advanced Retrieval:** Improved semantic search and source-grounded responses.
- **Learning Insights:** Student progress tracking and personalized practice.

---

## Getting Started

Guruji AI is currently intended for local development and testing.

### Prerequisites

- Python 3.12+
- Node.js and npm
- PostgreSQL
- Git

### Clone the Repository

```bash
git clone https://github.com/sharayukadu/Guruji-AI.git
cd Guruji-AI
```

### Backend Setup

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment on Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the database and environment variables, then apply migrations as described in `backend/README.md`.

Start the backend:

```bash
uvicorn app.main:app --reload
```

API documentation: http://127.0.0.1:8000/docs

### Frontend Setup

Open a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL provided by Vite, typically http://localhost:5173.

For detailed setup instructions, refer to:

- [Backend Documentation](backend/README.md)
- [Frontend Documentation](frontend/README.md)

**Note:** Keep API keys, database passwords, and `.env` files private. A configured AI provider API key is required for live AI-generated responses.

---

## Project Information

- **Project:** Guruji AI
- **Category:** Artificial Intelligence | Education Technology
- **Target Audience:** Students (Classes 1–12), Teachers, and Parents
- **Development:** Local Prototype
- **Developed by:** Sharayu Kadu

---

*Guruji AI — Learn. Ask. Understand.*