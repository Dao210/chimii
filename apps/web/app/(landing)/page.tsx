import { ChimiiLanding } from "@/features/landing/components/chimii-landing";
import { RedirectIfAuthenticated } from "@/features/landing/components/redirect-if-authenticated";

export { learningHomeMetadata as generateMetadata } from "@/features/landing/metadata";

export default function LandingPage() {
  return (
    <>
      <RedirectIfAuthenticated />
      <ChimiiLanding />
    </>
  );
}
