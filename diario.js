const ID = "diario-desbloqueavel";
const { DocumentSheetV2, DialogV2 } = foundry.applications.api;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

async function formulario(titulo, texto = "", longo = false) {
  const campo = longo
    ? `<textarea name="v" rows="8" style="width:100%">${esc(texto)}</textarea>`
    : `<input name="v" type="text" value="${esc(texto)}">`;
  const r = await DialogV2.prompt({
    window: { title: titulo },
    position: { width: 420 },
    content: campo,
    ok: { label: "Salvar", callback: (ev, btn) => btn.form.elements.v.value.trim() },
    rejectClose: false
  });
  return r || null;
}

const confirmar = titulo => DialogV2.confirm({ window: { title: titulo }, content: "<p>Tem certeza?</p>", rejectClose: false });

class DiarioDesbloqueavelSheet extends DocumentSheetV2 {
  get title() { return this.document.name; }
  ler() { return foundry.utils.deepClone(this.document.getFlag(ID, "dados") ?? this.document.flags["diario-segredos"]?.dados ?? { abas: [] }); }
  salvar(d) { return this.document.setFlag(ID, "dados", d); }

  static DEFAULT_OPTIONS = {
    window: { resizable: true },
    position: { width: 560, height: 520 },
    actions: {
      aba(ev, el) { this.aba = el.dataset.id; this.render(); },
      async novaAba() {
        const nome = await formulario("Nova guia");
        if (!nome) return;
        const d = this.ler(), id = foundry.utils.randomID();
        d.abas.push({ id, nome, notas: [] });
        this.aba = id;
        await this.salvar(d);
      },
      async renomear() {
        const nome = await formulario("Renomear guia", this.ler().abas.find(a => a.id === this.aba)?.nome);
        if (nome) this.mudar(a => a.nome = nome);
      },
      async apagarAba() {
        if (!await confirmar("Apagar guia e todas as notas")) return;
        const d = this.ler();
        d.abas = d.abas.filter(a => a.id !== this.aba);
        await this.salvar(d);
      },
      async novaNota() {
        const texto = await formulario("Nova nota (oculta)", "", true);
        if (texto) this.mudar(a => a.notas.push({ id: foundry.utils.randomID(), texto, visivel: false }));
      },
      async editar(ev, el) {
        const id = el.dataset.id;
        const atual = this.ler().abas.find(a => a.id === this.aba)?.notas.find(n => n.id === id);
        const texto = await formulario("Editar nota", atual?.texto, true);
        if (texto) this.mudar(a => { const n = a.notas.find(n => n.id === id); if (n) n.texto = texto; });
      },
      alternar(ev, el) {
        this.mudar(a => { const n = a.notas.find(n => n.id === el.dataset.id); if (n) n.visivel = !n.visivel; });
      },
      async apagar(ev, el) {
        const id = el.dataset.id;
        if (await confirmar("Apagar nota")) this.mudar(a => a.notas = a.notas.filter(n => n.id !== id));
      }
    }
  };

  async mudar(fn) {
    const d = this.ler(), a = d.abas.find(a => a.id === this.aba);
    if (!a) return;
    fn(a);
    await this.salvar(d);
  }

  async _renderHTML() {
    const gm = game.user.isGM;
    const abas = this.ler().abas;
    const atual = abas.find(a => a.id === this.aba) ?? abas[0];
    this.aba = atual?.id;
    const botao = (acao, rotulo, id = "") =>
      `<button type="button" data-action="${acao}" data-id="${id}" style="width:auto">${rotulo}</button>`;

    const guias = abas.map(a => {
      const reveladas = a.notas.filter(n => n.visivel).length;
      const total = gm ? a.notas.length : reveladas;
      const dica = gm ? `${reveladas} reveladas de ${total}` : `${total} notas`;
      const marca = a === atual ? "border-bottom:3px solid var(--color-warm-2,#c9593f)" : "opacity:.7";
      return `<button type="button" data-action="aba" data-id="${a.id}" title="${dica}" style="width:auto;${marca}">${esc(a.nome)} (${total})</button>`;
    }).join("");

    const notas = (atual?.notas ?? []).filter(n => gm || n.visivel).map(n => `
      <div style="border:1px solid #8886;border-radius:6px;padding:8px;margin-bottom:8px">
        <div style="white-space:pre-wrap">${esc(n.texto)}</div>
        ${gm ? `<div style="display:flex;gap:4px;margin-top:6px">
          ${botao("alternar", n.visivel ? "👁 Revelada (ocultar)" : "🔒 Oculta (revelar)", n.id)}
          ${botao("editar", "Editar", n.id)}${botao("apagar", "Apagar", n.id)}</div>` : ""}
      </div>`).join("");

    return `<div style="display:flex;flex-wrap:wrap;gap:4px">${guias}${gm ? botao("novaAba", "+ Guia") : ""}</div>
      ${gm && atual ? `<div style="display:flex;gap:4px;margin:8px 0">${botao("novaNota", "+ Nota")}${botao("renomear", "Renomear guia")}${botao("apagarAba", "Apagar guia")}</div>` : ""}
      <div style="overflow-y:auto;flex:1;margin-top:8px">${notas || "<p>Nada por aqui ainda.</p>"}</div>`;
  }

  _replaceHTML(html, content) {
    content.style.display = "flex";
    content.style.flexDirection = "column";
    content.innerHTML = html;
  }
}

Hooks.once("init", () => {
  foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntry, ID, DiarioDesbloqueavelSheet, {
    label: "Diário Desbloqueável", makeDefault: false
  });
});
