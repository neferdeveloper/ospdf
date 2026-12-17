import { formatBytes } from "@pdfly/shared";
import { useEffect, useState } from "react";
import { Button } from "../components/Button";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import styles from "./files.module.css";

interface PlanCard {
  id: string;
  label: string;
  storage: number;
  maxFile: number;
  retentionHours: number;
}

const PRICE: Record<string, string> = { free: "Free", pro: "$7 a month", business: "Let's talk" };

export function PricingPage() {
  const { user, signIn } = useSession();
  const [plans, setPlans] = useState<PlanCard[]>([]);
  const [current, setCurrent] = useState(user?.plan ?? "free");

  useEffect(() => {
    if (!user) return;
    void api.plans().then((data) => {
      setPlans(data.plans);
      setCurrent(data.current);
    });
  }, [user]);

  async function choose(plan: string) {
    await api.choosePlan(plan);
    if (user) signIn({ ...user, plan });
    setCurrent(plan);
  }

  if (!user) return <p className={styles.note}>Sign in to choose a plan.</p>;

  return (
    <div>
      <h1 className={styles.title}>Plans</h1>
      <p className={styles.note}>You are on {current}. Changing plan takes effect immediately.</p>
      <div className={styles.tabs} style={{ alignItems: "stretch" }}>
        {plans.map((plan) => (
          <article key={plan.id} className={styles.plan}>
            <h2>{plan.label}</h2>
            <strong>{PRICE[plan.id]}</strong>
            <ul>
              <li>{formatBytes(plan.storage)} storage</li>
              <li>Files up to {formatBytes(plan.maxFile)}</li>
              <li>Kept for {plan.retentionHours < 48 ? `${plan.retentionHours} hours` : `${plan.retentionHours / 24} days`}</li>
            </ul>
            <Button variant={plan.id === current ? "secondary" : "primary"} disabled={plan.id === current} onClick={() => void choose(plan.id)}>
              {plan.id === current ? "Current plan" : `Move to ${plan.label}`}
            </Button>
          </article>
        ))}
      </div>
    </div>
  );
}
