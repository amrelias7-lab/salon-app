// src/lib/auth/display-name.ts
// قراءة الاسم الكامل للمستخدم الحالي لعرضه في الترويسة (بصلاحياته هو، تحت RLS).

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export const getProfileFullName = cache(
  async (userId: string): Promise<string | null> => {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        console.error("[auth] تعذّرت قراءة اسم المستخدم:", error.message);
        return null;
      }

      const name = typeof data?.full_name === "string" ? data.full_name.trim() : "";
      return name.length > 0 ? name : null;
    } catch (error) {
      console.error("[auth] استثناء أثناء قراءة اسم المستخدم:", error);
      return null;
    }
  },
);