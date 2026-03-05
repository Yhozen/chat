"use client";

import { NeonAuthUIProvider } from "@neondatabase/auth/react";

import { authClient } from "@/lib/auth/client";
import { TRPCReactProvider } from "@/trpc/react";

export function AppProviders(props: { children: React.ReactNode }) {
  return (
    <NeonAuthUIProvider authClient={authClient} emailOTP>
      <TRPCReactProvider>{props.children}</TRPCReactProvider>
    </NeonAuthUIProvider>
  );
}
