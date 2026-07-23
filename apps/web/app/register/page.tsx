import { RegisterClient } from "./register-client";
import { isFreeEdition } from "@/features/billing/edition-policy";

export default function RegisterPage() {
  return <RegisterClient freeEdition={isFreeEdition()} />;
}
