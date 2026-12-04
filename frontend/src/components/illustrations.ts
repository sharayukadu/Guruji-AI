import studentAvatar from "@/assets/illustrations/student-avatar.webp";
import teacherAvatar from "@/assets/illustrations/teacher-avatar.webp";
import parentAvatar from "@/assets/illustrations/parent-avatar.webp";
import studentHero from "@/assets/illustrations/student-hero.webp";
import teacherHero from "@/assets/illustrations/teacher-hero.webp";
import parentHero from "@/assets/illustrations/parent-hero.webp";
import type { Role } from "@/lib/types";

export const avatarSrc: Record<Role, string> = { student: studentAvatar, teacher: teacherAvatar, parent: parentAvatar };
export const heroSrc: Record<Role, string> = { student: studentHero, teacher: teacherHero, parent: parentHero };
export const roleLabel: Record<Role, string> = { student: "Student", teacher: "Teacher", parent: "Parent" };
