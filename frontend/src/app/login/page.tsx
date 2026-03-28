"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/contexts/AuthContext";
import { getApiErrorMessage } from "@/lib/api";

function FlowingPattern() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    let width = (canvas.width = canvas.offsetWidth);
    let height = (canvas.height = canvas.offsetHeight);

    interface Pill {
      x: number;
      y: number;
      width: number;
      length: number;
      speed: number;
      isWhite: boolean;
    }

    let pills: Pill[] = [];
    const colWidth = 32;

    const initPills = () => {
      pills = [];
      const columns = Math.ceil(width / colWidth);

      for (let column = 0; column < columns; column += 1) {
        const numPills = 4 + Math.random() * 6;
        for (let index = 0; index < numPills; index += 1) {
          pills.push({
            x: column * colWidth + colWidth / 2,
            y: Math.random() * height * 2 - height,
            width: colWidth * 0.65,
            length: 40 + Math.random() * 160,
            speed: 0.5 + Math.random() * 0.9,
            isWhite: Math.random() > 0.45,
          });
        }
      }
    };

    initPills();

    let animationId = 0;

    const render = () => {
      context.fillStyle = "#0e0e0e";
      context.fillRect(0, 0, width, height);

      pills.forEach((pill) => {
        pill.y += pill.speed;
        if (pill.y > height + 150) {
          pill.y = -pill.length - Math.random() * 100;
        }

        context.beginPath();
        context.lineCap = "round";
        context.lineWidth = pill.width;
        context.strokeStyle = pill.isWhite ? "#dcb8ff" : "#8db8ff";
        context.moveTo(pill.x, pill.y);
        context.lineTo(pill.x, pill.y + pill.length);
        context.stroke();
      });

      animationId = window.requestAnimationFrame(render);
    };

    render();

    const handleResize = () => {
      width = canvas.width = canvas.offsetWidth;
      height = canvas.height = canvas.offsetHeight;
      initPills();
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.cancelAnimationFrame(animationId);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />;
}

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const token = window.localStorage.getItem("token");
    if (token) {
      router.replace("/dashboard");
    }
  }, [router]);

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      await login(identifier, password);
      router.replace("/dashboard");
    } catch (loginError) {
      setError(getApiErrorMessage(loginError, "Invalid credentials provided."));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden font-sans">
      <FlowingPattern />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(173,198,255,0.16),transparent_32%),radial-gradient(circle_at_bottom,rgba(220,184,255,0.12),transparent_36%)]" />

      <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-12">
        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-[420px] rounded-[2rem] border border-white/10 bg-[#101114]/88 px-8 py-10 shadow-[0_28px_80px_rgba(0,0,0,0.55),0_0_0_1px_rgba(173,198,255,0.08)] backdrop-blur-xl"
          initial={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.5 }}
        >
          <div className="mb-6 text-primary">
            <svg fill="currentColor" height="36" viewBox="0 0 40 40" width="36" xmlns="http://www.w3.org/2000/svg">
              <path d="M20 4L4 12V28L20 36L36 28V12L20 4ZM20 18L10 13L20 8L30 13L20 18Z" />
              <path d="M20 32L10 27V17L20 22L30 17V27L20 32Z" />
            </svg>
          </div>

          <button
            className="mb-6 flex w-fit items-center gap-2 text-sm font-semibold text-on-surface-variant transition-colors hover:text-primary"
            onClick={() => router.push("/")}
            type="button"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </button>

          <div>
            <h1 className="mb-2 text-2xl font-black tracking-tight text-white">Welcome back</h1>
            <p className="mb-8 text-xs font-semibold text-white/70">
              Sign in to continue to the decision intelligence workspace.
            </p>
          </div>

          <motion.form
            animate={{ opacity: 1 }}
            className="space-y-4"
            initial={{ opacity: 0 }}
            onSubmit={handleLogin}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            {error && (
              <div className="rounded-xl border border-error/40 bg-error/10 p-3 text-[13px] font-medium text-error">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-bold text-white/90">Institutional Email *</label>
              <input
                autoComplete="email"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 text-sm text-white outline-none transition-all placeholder:text-white/45 focus:border-primary focus:ring-4 focus:ring-primary/20"
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="Enter your institutional email"
                required
                type="email"
                value={identifier}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-white/90">Password *</label>
              <div className="relative">
                <input
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 pr-10 text-sm text-white outline-none transition-all placeholder:text-white/45 focus:border-primary focus:ring-4 focus:ring-primary/20"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter password"
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
                <button
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/60 transition-colors hover:text-tertiary"
                  onClick={() => setShowPassword((current) => !current)}
                  type="button"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between py-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input className="h-4 w-4 cursor-pointer rounded border-white/20 text-primary focus:ring-primary/30" type="checkbox" />
                <span className="text-xs font-bold text-white/80">Remember me</span>
              </label>
              <a className="text-xs font-bold text-tertiary hover:underline" href="#">
                Forgot your password?
              </a>
            </div>

            <button
              className="mt-4 w-full rounded-xl bg-gradient-to-r from-primary to-primary-container px-4 py-3.5 text-sm font-bold text-[#071221] shadow-[0_18px_38px_rgba(75,142,255,0.28)] transition-all hover:from-primary-container hover:to-primary hover:shadow-[0_20px_44px_rgba(75,142,255,0.36)] active:scale-[0.98] disabled:opacity-70"
              disabled={isLoading}
              type="submit"
            >
              {isLoading ? "Signing in..." : "Sign in"}
            </button>

            <div className="relative py-4 flex items-center justify-center">
              <div className="absolute inset-x-0 border-t border-white/10" />
              <span className="relative bg-[#101114] px-4 text-xs font-semibold text-white/60">Alternative sign-in</span>
            </div>

            <button
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-bold text-white/90 transition-all hover:border-primary/25 hover:bg-primary/10 active:scale-[0.98]"
              type="button"
            >
              <svg height="18" viewBox="0 0 24 24" width="18" xmlns="http://www.w3.org/2000/svg">
                <g transform="matrix(1, 0, 0, 1, 27.009001, -39.238998)">
                  <path d="M -3.264 51.509 C -3.264 50.719 -3.334 49.969 -3.454 49.239 L -14.754 49.239 L -14.754 53.749 L -8.284 53.749 C -8.574 55.229 -9.424 56.479 -10.684 57.329 L -10.684 60.329 L -6.824 60.329 C -4.564 58.239 -3.264 55.159 -3.264 51.509 Z" fill="#4285F4" />
                  <path d="M -14.754 63.239 C -11.514 63.239 -8.804 62.159 -6.824 60.329 L -10.684 57.329 C -11.764 58.049 -13.134 58.489 -14.754 58.489 C -17.884 58.489 -20.534 56.379 -21.484 53.529 L -25.464 53.529 L -25.464 56.619 C -23.494 60.539 -19.444 63.239 -14.754 63.239 Z" fill="#34A853" />
                  <path d="M -21.484 53.529 C -21.734 52.809 -21.864 52.039 -21.864 51.239 C -21.864 50.439 -21.724 49.669 -21.484 48.949 L -21.484 45.859 L -25.464 45.859 C -26.284 47.479 -26.754 49.299 -26.754 51.239 C -26.754 53.179 -26.284 54.999 -25.464 56.619 L -21.484 53.529 Z" fill="#FBBC05" />
                  <path d="M -14.754 43.989 C -12.984 43.989 -11.404 44.599 -10.154 45.789 L -6.734 42.369 C -8.804 40.429 -11.514 39.239 -14.754 39.239 C -19.444 39.239 -23.494 41.939 -25.464 45.859 L -21.484 48.949 C -20.534 46.099 -17.884 43.989 -14.754 43.989 Z" fill="#EA4335" />
                </g>
              </svg>
              Continue with Google
            </button>

            <div className="pt-4 text-center">
              <p className="text-xs font-bold text-white/65">
                Need access?{" "}
                <a className="text-tertiary hover:underline" href="#">
                  Contact your administrator
                </a>
              </p>
            </div>
          </motion.form>
        </motion.div>
      </div>
    </div>
  );
}
