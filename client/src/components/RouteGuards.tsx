import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { BrandMark } from "./Brand";

function FullPageSpinner() {
  return (
    <div className="flex h-full items-center justify-center text-ink">
      <BrandMark className="h-8 w-8 animate-pulse" />
    </div>
  );
}

/** Only signed-in users get through; everyone else goes to /login. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "anonymous") return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Login and signup pages: signed-in users are sent straight to the chat. */
export function PublicOnlyRoute() {
  const { status } = useAuth();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "authenticated") return <Navigate to="/chat" replace />;
  return <Outlet />;
}
