import { lazy } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { PageLoader } from "@/components/ui";
import { LoginPage } from "@/features/auth/LoginPage";
import { SignupPage } from "@/features/auth/SignupPage";
import { ChatPage } from "@/features/chat/ChatPage";
const PracticeQuizPage = lazy(() => import("@/features/practice/PracticeQuizPage").then((m) => ({ default: m.PracticeQuizPage })));
const StudyMaterialPage = lazy(() => import("@/features/study/StudyMaterialPage").then((m) => ({ default: m.StudyMaterialPage })));
const MaterialForm = lazy(() => import("@/features/study/MaterialForm").then((m) => ({ default: m.MaterialForm })));
const MaterialDetail = lazy(() => import("@/features/study/MaterialDetail").then((m) => ({ default: m.MaterialDetail })));
const ProfilePage = lazy(() => import("@/features/profile/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage").then((m) => ({ default: m.SettingsPage })));

function Protected() {
  const { status } = useAuth(); const loc = useLocation();
  if (status === "loading") return <PageLoader />;
  if (status === "anon") return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <Outlet />;
}
function Public() {
  const { status } = useAuth();
  if (status === "loading") return <PageLoader />;
  if (status === "authed") return <Navigate to="/chat" replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Public />}><Route path="/login" element={<LoginPage />} /><Route path="/signup" element={<SignupPage />} /></Route>
      <Route element={<Protected />}>
        <Route element={<AppLayout />}>
          <Route path="/chat/:id?" element={<ChatPage />} />
          <Route path="/practice-quiz" element={<PracticeQuizPage />} />
          <Route path="/study-material" element={<StudyMaterialPage />} />
          <Route path="/study-material/new" element={<MaterialForm />} />
          <Route path="/study-material/:id" element={<MaterialDetail />} />
          <Route path="/study-material/:id/edit" element={<MaterialForm />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/chat" replace />} />
    </Routes>
  );
}
