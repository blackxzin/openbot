import { Button, Input } from "@openbot/ui";
import { AgentAvatar } from "@openbot/ui/features/agents/AgentAvatar";
import { useText } from "@openbot/ui/text";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { useNavigation } from "../../navigation";
import { createAgentActivity } from "../agents/agent-activity";
import { useAgents } from "../agents/agents-context";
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
  const placeholder = t("app.mission.search");
  return (
    <dialog class="mission-control" ref={dialog} aria-label={t("app.mission.title")} onClose={props.close}>
      <header>
        <h2>{t("app.mission.title")}</h2>
        <Button variant="ghost" type="button" aria-label={t("app.mission.close")} onClick={() => dialog.close()}>
          ×
        </Button>
      </header>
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
