"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { canManageClientPortfolio } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export type ProductStatusState = { error?: string; success?: string };

export async function updateProductStatus(
  _previousState: ProductStatusState,
  formData: FormData
): Promise<ProductStatusState> {
  const membership = await getCurrentMembership();
  if (!membership || !canManageClientPortfolio(membership.role, membership.isInternal)) {
    return { error: "No tienes permiso para administrar productos." };
  }

  const productId = String(formData.get("product_id") ?? "");
  const activeValue = String(formData.get("active") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) {
    return { error: "El producto no es válido." };
  }
  if (activeValue !== "true" && activeValue !== "false") {
    return { error: "El estado no es válido." };
  }

  const active = activeValue === "true";
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_product_status", {
    target_product_id: productId,
    target_active: active,
  });
  if (error) {
    console.error("Product status update failed", { code: error.code, message: error.message });
    return { error: "No fue posible actualizar el producto." };
  }

  revalidatePath("/products");
  return { success: active ? "Producto activado." : "Producto desactivado." };
}