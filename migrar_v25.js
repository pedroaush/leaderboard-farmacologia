/* Cria as colunas do ajuste individual. Rode no console ANTES do deploy do v25.
   É idempotente: rodar duas vezes não causa dano.                          */
(async () => {
  const T = localStorage.getItem("teacherSessionToken");
  if (!T) { console.error("Faça login como super admin."); return; }
  const sql = async (q) => {
    const r = await fetch("/api/trpc/superAdmin.runMigration", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ json: { sessionToken: T, sql: q } }) });
    const j = await r.json();
    if (j.error) throw new Error(j.error.message || JSON.stringify(j.error));
    return j.result?.data?.rows ?? j.result?.data?.json?.rows ?? [];
  };

  const existentes = await sql(`
    SELECT COLUMN_NAME AS col FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'jigsawScores'
      AND COLUMN_NAME LIKE 'ajusteFase1%'`);
  const tem = new Set(existentes.map((r) => r.col));

  const colunas = [
    ["ajusteFase1",       "DECIMAL(5,2) NOT NULL DEFAULT '0.00'"],
    ["ajusteFase1Motivo", "VARCHAR(255) NULL"],
    ["ajusteFase1Por",    "VARCHAR(120) NULL"],
    ["ajusteFase1Em",     "TIMESTAMP NULL"],
  ];
  for (const [nome, tipo] of colunas) {
    if (tem.has(nome)) { console.log(`• ${nome} já existe`); continue; }
    await sql(`ALTER TABLE jigsawScores ADD COLUMN \`${nome}\` ${tipo}`);
    console.log(`✔ ${nome} criada`);
  }

  console.table(await sql(`
    SELECT COLUMN_NAME AS coluna, COLUMN_TYPE AS tipo, IS_NULLABLE AS aceita_nulo
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'jigsawScores'
      AND COLUMN_NAME LIKE 'ajusteFase1%'`));
  console.log("%cPronto. Agora pode dar o deploy do v25.", "color:#080;font-weight:bold");
})();
