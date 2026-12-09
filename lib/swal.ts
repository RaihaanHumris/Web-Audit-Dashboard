import Swal from "sweetalert2";

export const Toast = Swal.mixin({
  toast: true,
  position: "bottom-end",
  showConfirmButton: false,
  timer: 3000,
  timerProgressBar: true,
  background: "#121214",
  color: "#f4f4f5",
  customClass: {
    popup: "border border-white/10 rounded-lg shadow-xl text-sm",
  },
});

type ConfirmDialogOptions = {
  title: string;
  text: string;
  confirmText: string;
  variant?: "danger" | "primary";
};

export async function confirmDialog({
  title,
  text,
  confirmText,
  variant = "primary",
}: ConfirmDialogOptions): Promise<boolean> {
  const result = await Swal.fire({
    title,
    text,
    icon: variant === "danger" ? "warning" : undefined,
    background: "#121214",
    color: "#f4f4f5",
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: "Batal",
    confirmButtonColor: variant === "danger" ? "#dc2626" : "#10b981",
    cancelButtonColor: "#3f3f46",
    customClass: {
      popup: "border border-white/10 rounded-lg shadow-xl",
      confirmButton: "rounded-md px-4 py-2 font-medium",
      cancelButton: "rounded-md px-4 py-2 font-medium",
    },
    reverseButtons: true,
  });
  return result.isConfirmed;
}
