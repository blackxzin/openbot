import { Button, Input } from "@openbot/ui";
import { AgentAvatar } from "@openbot/ui/features/agents/AgentAvatar";
import { useText } from "@openbot/ui/text";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { useNavigation } from "../../navigation";
import { useTurns } from "../../turns";
import { createAgentActivity } from "../agents/agent-activity";
import { useAgents } from "../agents/agents-context";
import { useConversation } from "../conversation/conversation-context";
import { useServers } from "../servers/servers-context";

export function MissionControl(props: { close: () => void }) {
  const { agentList, agentListSettled, userHiddenAgentIds, setPanelRequest, creatingAgent } = useAgents();
  const { activeServerSupportsCapability } = useServers();
  const { selectAgent } = useNavigation();
  const { agentStates, workingTurns } = createAgentActivity();
  const { t } = useText();
  const labels = {
    all: t("app.mission.all"),
    working: t("app.mission.working"),
    waiting: t("app.mission.waiting"),
    unread: t("app.mission.unread"),
    responded: t("app.mission.responded"),
    routine: t("app.mission.routine"),
    limited: t("app.mission.limited"),
    idle: t("app.mission.idle"),
    approval: t("app.mission.approval"),
    takeover: t("app.mission.takeover"),
    question: t("app.mission.question"),
  };
  const filters = ["all", "working", "waiting", "unread"] as const;
  type Filter = (typeof filters)[number];
  const [filter, setFilter] = createSignal<Filter>("all");
  const [search, setSearch] = createSignal("");
  const agents = createMemo(() => agentList().filter((agent) => !userHiddenAgentIds().has(agent.id)));
  const { turnStepLines, failedTurns } = useTurns();
  const { conversations } = useConversation();
  const activeFolders = createMemo(() => {
    const folders = new Map<string, Set<string>>();
    for (const agent of agents()) {
      if (!workingTurns()[agent.id]) continue;
      for (const path of [agent.workspacePath, ...(agent.additionalFolders ?? [])]) {
        if (!path) continue;
        const ids = folders.get(path) ?? new Set<string>();
        ids.add(agent.id);
        folders.set(path, ids);
      }
    }
    return folders;
  });
  const state = (id: string) => agentStates()[id];
  const matches = (id: string, key: Filter) =>
    key === "all" || (key === "working" ? !!workingTurns()[id] : state(id)?.kind === key);
  const searched = createMemo(() => {
    const term = search().trim().toLowerCase();
    return agents().filter((agent) => [agent.name, agent.provider, agent.model].join(" ").toLowerCase().includes(term));
  });
  const visible = createMemo(() => searched().filter((agent) => matches(agent.id, filter())));
  function status(id: string) {
    const value = state(id);
    if (!value) return labels.idle;
    if (value.kind === "waiting") return labels[value.reason];
    if (value.kind === "unread") return `${labels.unread} · ${value.count}`;
    return labels[value.kind];
  }
  let dialog!: HTMLDialogElement;
  onSettled(() => {
    dialog.showModal();
  });
  function open(agentId: string, pane?: "browser" | "terminal") {
    if (!selectAgent(agentId)) return;
    setPanelRequest(pane ? { agentId, pane } : null);
    dialog.close();
  }
  const alerts = createMemo(() =>
    agents().flatMap((agent) => {
      const id = agent.id;
      const turn = workingTurns()[id];
      const reasons: string[] = [];
      const current = state(id);
      if (current?.kind === "waiting" || current?.kind === "limited") reasons.push(status(id));
      if (!turn && failedTurns()[id]) reasons.push(t("app.mission.failed"));
      if (turn) {
        const tail = turnStepLines()[turn]?.slice(-3);
        if (tail?.length === 3 && tail.every((step) => step.error && step.text === tail[0]?.text))
          reasons.push(t("app.mission.repeated"));
        for (const [path, ids] of activeFolders()) {
          if (ids.size > 1 && ids.has(id)) reasons.push([t("app.mission.overlap"), path].join(" · "));
        }
      }
      return reasons.length ? [{ id, name: agent.name, reasons: reasons.join(" · ") }] : [];
    }),
  );
  const placeholder = t("app.mission.search");
  return (
    <dialog class="mission-control" ref={dialog} aria-label={t("app.mission.title")} onClose={props.close}>
      <header>
        <h2>{t("app.mission.title")}</h2>
        <Button variant="ghost" type="button" aria-label={t("app.mission.close")} onClick={() => dialog.close()}>
          ×
        </Button>
      </header>
      <Show when={alerts().length > 0}>
        <section class="mission-alerts" aria-live="polite">
          <h3>
            {t("app.mission.alerts")} · {alerts().length}
          </h3>
          <For each={alerts()} keyed={(row) => row.id}>
            {(row) => (
              <Button variant="ghost" type="button" disabled={creatingAgent()} onClick={() => open(row().id)}>
                <strong>{row().name}</strong> {row().reasons}
              </Button>
            )}
          </For>
        </section>
      </Show>
      <div class="mission-tools">
        <For each={filters} keyed={(key) => key}>
          {(key) => (
            <Button
              variant="ghost"
              type="button"
              aria-pressed={filter() === key() ? "true" : "false"}
              onClick={() => setFilter(key())}
            >
              {labels[key()]} <span>{searched().filter((a) => matches(a.id, key())).length}</span>
            </Button>
          )}
        </For>
        <Input
          type="search"
          aria-label={placeholder}
          placeholder={placeholder}
          onInput={(event) => setSearch(event.currentTarget.value)}
        />
      </div>
      <Show when={agentListSettled()} fallback={<p>{t("app.mission.loading")}</p>}>
        <div class="mission-grid">
          <For
            each={visible()}
            keyed={(agent) => agent.id}
            fallback={<p>{agents().length ? t("app.mission.none") : t("app.mission.empty")}</p>}
          >
            {(agent) => {
              const id = () => agent().id;
              const step = () => {
                const turn = workingTurns()[id()];
                return turn ? turnStepLines()[turn]?.at(-1)?.text : undefined;
              };
              const shared = createMemo(() => {
                const peers = new Set<string>();
                for (const ids of activeFolders().values()) {
                  if (ids.has(id())) for (const other of ids) if (other !== id()) peers.add(other);
                }
                return agents()
                  .filter((a) => peers.has(a.id))
                  .map((a) => a.name)
                  .join(", ");
              });
              const exchange = createMemo(() => {
                const item = conversations[id()]?.messages.findLast((m) => m.exchange)?.exchange;
                if (!item) return "";
                const sender = agents().find((a) => a.id === item.senderAgentId);
                const recipients = agents().filter((a) => item.recipientAgentIds.includes(a.id));
                return sender && recipients.length
                  ? [sender.name, recipients.map((a) => a.name).join(", ")].join(" → ")
                  : "";
              });
              return (
                <article>
                  <header>
                    <AgentAvatar agent={agent()} motion="idle" style={{ width: "40px", height: "40px" }} />
                    <div>
                      <h3>{agent().name}</h3>
                      <small>
                        {agent().provider} · {agent().model}
                      </small>
                    </div>
                  </header>
                  <p data-state={state(id())?.kind}>{status(id())}</p>
                  <Show when={step()}>
                    <div class="mission-detail">
                      {t("app.mission.step")} · {step()}
                    </div>
                  </Show>
                  <Show when={exchange()}>
                    <div class="mission-detail">
                      {t("app.mission.exchange")} · {exchange()}
                    </div>
                  </Show>
                  <Show when={shared()}>
                    <div class="mission-detail mission-warning">
                      {t("app.mission.shared")} · {shared()}
                    </div>
                  </Show>
                  <footer>
                    <Button variant="ghost" type="button" disabled={creatingAgent()} onClick={() => open(id())}>
                      {t("app.mission.chat")}
                    </Button>
                    <Button
                      variant="ghost"
                      type="button"
                      disabled={creatingAgent()}
                      onClick={() => open(id(), "terminal")}
                    >
                      {t("app.mission.terminal")}
                    </Button>
                    <Show when={activeServerSupportsCapability("browser-control")}>
                      <Button
                        variant="ghost"
                        type="button"
                        disabled={creatingAgent()}
                        onClick={() => open(id(), "browser")}
                      >
                        {t("app.mission.browser")}
                      </Button>
                    </Show>
                  </footer>
                </article>
              );
            }}
          </For>
        </div>
      </Show>
    </dialog>
  );
}
