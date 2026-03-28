"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

import api from "@/lib/api";

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  institution: string;
  institution_id: string;
}

interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  institution_name: string;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (data: RegisterPayload) => Promise<void>;
  logout: () => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(() => {
    if (typeof window === "undefined") {
      return true;
    }
    return Boolean(window.localStorage.getItem("token"));
  });

  useEffect(() => {
    const token = window.localStorage.getItem("token");
    if (!token) {
      return;
    }

    api
      .get<User>("/auth/me")
      .then((response) => {
        setUser(response.data);
      })
      .catch(() => {
        window.localStorage.removeItem("token");
        setUser(null);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const login = async (email: string, password: string) => {
    const response = await api.post<{ access_token: string; user: User }>("/auth/login", {
      email,
      password,
    });
    window.localStorage.setItem("token", response.data.access_token);
    setUser(response.data.user);
  };

  const register = async (data: RegisterPayload) => {
    const response = await api.post<{ access_token: string; user: User }>("/auth/register", data);
    window.localStorage.setItem("token", response.data.access_token);
    setUser(response.data.user);
  };

  const logout = () => {
    window.localStorage.removeItem("token");
    setUser(null);
    window.location.href = "/login";
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
