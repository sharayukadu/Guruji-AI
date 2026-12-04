// Hand-written mirror of the backend contract (backend/docs/API.md). Keep in sync with /openapi.json.
export type Role = "student" | "teacher" | "parent";
export type Lang = "en" | "hi" | "mr";
export type Difficulty = "easy" | "medium" | "hard";

export interface StudentProfile { board: string; class_level: number; medium: string; preferred_subjects: string[]; learning_preferences: string | null }
export interface TeacherProfile { board: string; teaching_classes: number[] }
export interface User {
  id: string; role: Role; avatar: Role; name: string; nickname: string | null; email: string; phone: string | null;
  student: StudentProfile | null; teacher: TeacherProfile | null;
}
export interface AuthResponse { access_token: string; token_type: string; expires_in: number; user: User }
export interface Settings { response_language: Lang; voice_en: string; voice_hi: string; voice_mr: string; speaking_speed: number; theme: "light" | "dark" }
export interface Voice { id: string; name: string; language: Lang; description: string }
export interface Options { boards: string[]; mediums: string[]; classes: number[]; languages: Record<Lang, string>; difficulties: Difficulty[]; subjects?: string[]; roles: Role[]; voices: Voice[] }

export interface SignupBody {
  role: Role; name: string; nickname?: string; email: string; phone?: string; password: string; consent_accepted: boolean;
  board?: string; class_level?: number; medium?: string; preferred_subjects?: string[]; learning_preferences?: string;
  teaching_classes?: number[]; response_language?: Lang;
}
export interface LoginBody { email: string; password: string; role: Role; account_id?: string }
export interface AccountChoice { id: string; name: string; nickname: string | null }

export interface Conversation { id: string; title: string; created_at: string; last_message_at: string }
export interface ConversationList { items: Conversation[]; next_cursor: string | null }
export interface Message { id: string; role: "user" | "assistant"; content: string; input_mode: string; feedback: number; created_at: string }
export interface ConversationDetail extends Conversation { messages: Message[] }

export interface PublicQuestion { index: number; question: string; options: string[] }
export interface PracticeQuestion extends PublicQuestion { correct_index: number; explanation: string }
export interface Practice { id: string; subject: string; topic: string; difficulty: Difficulty; class_level: number | null; questions: PracticeQuestion[] }
export interface Quiz { id: string; subject: string; topic: string; difficulty: Difficulty; class_level: number | null; submitted: boolean; questions: PublicQuestion[] }
export interface ReviewItem { index: number; question: string; options: string[]; selected: number | null; correct_index: number; correct: boolean; explanation: string }
export interface QuizResult { quiz_id: string; score: number; total: number; percentage: number; submitted_at: string; review: ReviewItem[] }
export interface ActivityBody { subject: string; topic: string; difficulty: Difficulty; num_questions: number; class_level?: number }

export interface TicketResponse { ticket: string; ws_path: string; expires_in: number; language: Lang; voice: Voice; max_session_seconds: number; audio: { input: string; output: string } }
export type VoiceState = "idle" | "connecting" | "listening" | "speaking" | "paused" | "reconnecting" | "ended" | "error";
