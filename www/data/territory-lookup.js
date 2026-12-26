/* AZIMUTE — www/data/territory-lookup.js
 * Tabela pura de Redes de Rádio por Batalhão e índice verificado de Bairros -> BPM/Cia.
 * Sem manipulação de DOM; consumido por territory-units.js.
 */
(function (global) {
  "use strict";

  const RADIO_REDE_BY_BPM = {
    "1":  { rpm: "1ª RPM", bpm: "1º BPM",  letra: "A", label: "REDE: 1ª RPM / 1º BPM A" },
    "5":  { rpm: "1ª RPM", bpm: "5º BPM",  letra: "A", label: "REDE: 1ª RPM / 5º BPM A" },
    "13": { rpm: "1ª RPM", bpm: "13º BPM", letra: "A", label: "REDE: 1ª RPM / 13º BPM A" },
    "16": { rpm: "1ª RPM", bpm: "16º BPM", letra: "A", label: "REDE: 1ª RPM / 16º BPM A" },
    "18": { rpm: "2ª RPM", bpm: "18º BPM", letra: "A", label: "REDE: 2ª RPM / 18º BPM A" },
    "22": { rpm: "1ª RPM", bpm: "22º BPM", letra: "A", label: "REDE: 1ª RPM / 22º BPM A" },
    "33": { rpm: "2ª RPM", bpm: "33º BPM", letra: "B", label: "REDE: 2ª RPM / 33º BPM B" },
    "34": { rpm: "1ª RPM", bpm: "34º BPM", letra: "B", label: "REDE: 1ª RPM / 34º BPM B" },
    "39": { rpm: "2ª RPM", bpm: "39º BPM", letra: "A", label: "REDE: 2ª RPM / 39º BPM A" },
    "40": { rpm: "2ª RPM", bpm: "40º BPM", letra: "A", label: "REDE: 2ª RPM / 40º BPM A" },
    "41": { rpm: "1ª RPM", bpm: "41º BPM", letra: "B", label: "REDE: 1ª RPM / 41º BPM B" },
    "48": { rpm: "2ª RPM", bpm: "48º BPM", letra: "A", label: "REDE: 2ª RPM / 48º BPM A" },
    "49": { rpm: "1ª RPM", bpm: "49º BPM", letra: "B", label: "REDE: 1ª RPM / 49º BPM B" },
    "66": { rpm: "2ª RPM", bpm: "66º BPM", letra: "B", label: "REDE: 2ª RPM / 66º BPM B" }
  };

  function resolveRadioRedeForBpm(bpmOrUnitName, existingRede) {
    const raw = String(bpmOrUnitName || "");
    const m = raw.match(/\b(\d{1,3})\s*[ºo°]?\s*BPM\b/i);
    if (m && RADIO_REDE_BY_BPM[m[1]]) {
      return RADIO_REDE_BY_BPM[m[1]].label;
    }
    if (existingRede && /\bREDE\s*:/i.test(existingRede)) {
      return String(existingRede).trim();
    }
    return raw ? ("REDE: " + raw.trim()) : "REDE: Não informada";
  }

  const VERIFIED_BAIRROS_INDEX = [
    // 22º BPM (Belo Horizonte - 1ª RPM) — Rede A
    { bpm: "22º BPM", cia: "124ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 22º BPM A", bairros: ["Morro do Papagaio", "Santa Lúcia", "Santo Antônio", "Belvedere", "Santa Rita de Cássia", "Vila Barragem Santa Lúcia", "Vila Estrela", "Cidade Jardim", "São Bento", "São Pedro"] },
    { bpm: "22º BPM", cia: "125ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 22º BPM A", bairros: ["Morro das Pedras", "Prado", "Nova Suíça", "Nova Suica", "Nova Suíssa", "Nova Suissa", "Gutierrez", "Calafate", "Vila Santa Sofia", "Vila São Jorge", "Vila Leonina", "Jardim América", "Nova Granada", "Barroca", "Grajaú", "Alto Barroca"] },
    { bpm: "22º BPM", cia: "127ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 22º BPM A", bairros: ["Aglomerado da Serra", "Serra", "Sion", "Cruzeiro", "Vila Nossa Senhora de Fátima", "Vila Marçola", "Vila Marcola", "Vila Santana do Cafezal", "Mangabeiras", "São Lucas", "Sao Lucas", "PC", "Pau Comeu", "Vila Pau Comeu", "PC (Pau Comeu)", "Carmo", "Anchieta"] },
    { bpm: "22º BPM", cia: "128ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 22º BPM A", bairros: ["Alto Vera Cruz", "Paraíso", "Saudade", "Esplanada", "Conjunto Taquaril", "Taquaril", "Santa Efigênia", "Pompéia", "Jonas Veiga", "Vera Cruz"] },
    // 5º BPM (Belo Horizonte - 1ª RPM) — Rede A
    { bpm: "5º BPM", cia: "10ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 5º BPM A", bairros: ["Gameleira", "Nova Gameleira", "Califórnia", "Conjunto Califórnia", "Camargos", "Dom Bosco", "Madre Gertrudes", "Minas Brasil", "Nova Cintra", "Salgado Filho", "Betânia", "Cabana", "Cabana do Pai Tomás", "Estrela do Oriente", "Palmeiras", "Cinquentenário", "Vista Alegre", "Vila Oeste", "Conjunto Pongelupe", "Oeste"] },
    { bpm: "5º BPM", cia: "126ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 5º BPM A", bairros: ["Estoril", "Buritis", "Buritis A", "Buritis B", "Havaí", "Havai", "Estrela Dalva", "Olhos d'Água", "Olhos d Agua", "Pilar", "Ventosa", "Jardim América A", "Jardim América B"] },
    // 1º BPM (Belo Horizonte - 1ª RPM) — Rede A
    { bpm: "1º BPM", cia: "3ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 1º BPM A", bairros: ["Área Hospitalar", "Area Hospitalar", "Funcionários", "Funcionarios", "Floresta"] },
    { bpm: "1º BPM", cia: "4ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 1º BPM A", bairros: ["Savassi", "Boa Viagem", "Lourdes"] },
    { bpm: "1º BPM", cia: "5ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 1º BPM A", bairros: ["Barro Preto", "Santo Agostinho", "Assembleia"] },
    { bpm: "1º BPM", cia: "6ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 1º BPM A", bairros: ["Centro", "Hipercentro", "Terminal Rodoviário", "Praça Sete", "Mercado Central"] },
    // 16º BPM (Belo Horizonte - 1ª RPM) — Rede A
    { bpm: "16º BPM", cia: "20ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 16º BPM A", bairros: ["Sagrada Família", "Santa Tereza", "Colégio Batista", "Horto", "Horto Florestal", "Cachoeirinha", "Silveira", "Concórdia", "Bernardo Vasconcelos", "Graça", "Bairro da Graça", "Renascença", "Nova Floresta"] },
    { bpm: "16º BPM", cia: "22ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 16º BPM A", bairros: ["São Paulo", "Vila São Paulo", "Andiroba", "Goiânia", "Santa Cruz", "Fernão Dias", "Penha", "Dom Joaquim", "Ipiranga", "Palmares", "Pirajá", "Maria Goretti", "São Marcos", "Ipê", "Maria Virgínia"] },
    { bpm: "16º BPM", cia: "23ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 16º BPM A", bairros: ["Cidade Nova", "Casa Branca", "União", "Vila de Sá", "Boa Vista", "Nova Vista", "Alberto Cintra", "São Geraldo", "Santa Inês"] },
    { bpm: "16º BPM", cia: "24ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 16º BPM A", bairros: ["Jardim Vitória", "São Gabriel", "Ribeiro de Abreu", "Nazaré", "Paulo VI", "Capitão Eduardo", "Beija-Flor", "Pousada Santo Antônio", "Vitória", "Ouro Minas", "Dom Silvério", "Vista do Sol", "Conjunto Ribeiro de Abreu", "Beira Linha", "Belmonte", "Acaiaca", "Vila Red Bull", "Conjunto Paulo VI", "Montes Claros", "Vila da Luz"] },
    // 34º BPM (Belo Horizonte - 1ª RPM) — Rede B
    { bpm: "34º BPM", cia: "8ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 34º BPM B", bairros: ["Glória", "Gloria", "Pindorama", "Alípio de Melo", "Alipio de Melo", "São José", "Sao Jose", "São Salvador", "Sao Salvador", "Castelo", "Serrano", "Tijuca", "Sarandi"] },
    { bpm: "34º BPM", cia: "9ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 34º BPM B", bairros: ["Carlos Prates", "Coração Eucarístico", "Coracao Eucaristico", "Caiçara", "Caiçaras", "Caicara", "Caicaras", "Padre Eustáquio", "Padre Eustaquio", "João Pinheiro", "Joao Pinheiro", "Jardim Montanhês", "Jardim Montanhes", "Praça São Vicente", "Praca Sao Vicente", "Praça Geraldo Torres", "Praca Geraldo Torres", "Três Pontas", "Tres Pontas", "Dom Cabral"] },
    { bpm: "34º BPM", cia: "17ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 34º BPM B", bairros: ["Santa Terezinha", "Ouro Preto", "Bandeirantes", "Pampulha", "São Luiz", "Sao Luiz", "São Luís", "Sao Luis", "Julita Nogueira Soares", "Conceição do Mato Dentro", "Conceicao do Mato Dentro", "Confisco", "Paquetá", "Paqueta", "Jardim Alvorada", "São Francisco", "Sao Francisco", "Mineirão", "Mineirao", "Parque Ecológico", "Parque Ecologico", "Aeroporto", "Engenho Nogueira", "Braúnas", "Braunas", "Garças", "Garcas", "Trevo"] },
    { bpm: "34º BPM", cia: "21ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 34º BPM B", bairros: ["Pedreira Prado Lopes", "PPL", "Pedreira Prado Lopes (PPL)", "Ermelinda", "Aparecida", "Lagoinha", "Pinheiros", "Vila dos Pinheiros", "Sumaré", "Sumare", "Sunare", "Santo André", "Santo Andre", "Bonfim", "Bom Jesus", "Pedro II", "Nova Esperança", "Nova Esperanca", "São Cristóvão", "Sao Cristovao", "Indaiá", "Indaia"] },
    // 41º BPM (Belo Horizonte - 1ª RPM) — Rede B
    { bpm: "41º BPM", cia: "11ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 41º BPM B", bairros: ["Barreiro", "Barreiro de Baixo", "Barreiro de Cima", "Cardoso", "Diamante", "Vila Cemig", "Bairro das Indústrias", "Olaria", "Marieta I", "Bonsucesso", "Araguaia", "Flávio de Oliveira", "Alta Tensão", "Santa Margarida", "Átila de Paiva", "Atila de Paiva", "Joana D'Arc", "Joana D Arc", "Joana Dark", "Vila Joana D'Arc", "Flávio Marques Lisboa", "Teixeira Dias", "Milionários", "Novo das Indústrias", "Santa Helena", "Miramar"] },
    { bpm: "41º BPM", cia: "12ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 41º BPM B", bairros: ["Vila Pinho", "Vale do Jatobá", "Tirol", "Lindéia", "Lindeia", "Independência", "Itaipu", "Vila Batik", "Conjunto Jatobá", "CDI Jatobá", "João Paulo II", "Mangueiras", "Ernesto Nascimento", "Petrópolis", "Santa Cecília", "Jardim do Vale", "Jatobá", "Regina", "Marilândia"] },
    // 13º BPM (Belo Horizonte - 1ª RPM) — Rede A
    { bpm: "13º BPM", cia: "", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 13º BPM A", bairros: ["Planalto", "Guarani", "Tupi", "Aarão Reis", "Floramar", "Heliópolis", "Jaqueline", "Jardim Guanabara", "Providência", "São Bernardo", "Vila Clóris"] },
    // 49º BPM (Belo Horizonte - 1ª RPM) — Rede B
    { bpm: "49º BPM", cia: "14ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 49º BPM B", bairros: ["Venda Nova", "Jardim dos Comerciários", "Jardim Comerciários", "Letícia", "Leticia", "Serra Verde", "Mantiqueira", "Cenáculo", "Cenaculo", "São João Batista", "Rio Branco", "Piratininga"] },
    { bpm: "49º BPM", cia: "15ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 49º BPM B", bairros: ["Jardim Leblon", "Céu Azul", "Ceu Azul", "Santa Amélia", "Santa Amelia", "Santa Mônica", "Santa Monica", "Enseada das Garças", "Copacabana"] },
    // 18º BPM (Contagem - 2ª RPM) — Rede A
    { bpm: "18º BPM", cia: "133ª Cia", cidade: "Contagem", rede: "REDE: 2ª RPM / 18º BPM A", bairros: ["Centro", "Sede", "Fonte Grande", "Nossa Senhora do Carmo", "Bernardo Monteiro", "Alvorada", "Camilo Alves", "Santa Helena", "Colonial", "Praia", "Três Barras"] },
    { bpm: "18º BPM", cia: "131ª Cia", cidade: "Contagem", rede: "REDE: 2ª RPM / 18º BPM A", bairros: ["Ressaca", "Laguna", "Cabral", "Arpoador", "São Joaquim", "Candida Ferreira", "Guanabara", "Colorado", "Oitis", "Morada Nova"] },
    { bpm: "18º BPM", cia: "39ª Cia", cidade: "Contagem", rede: "REDE: 2ª RPM / 18º BPM A", bairros: ["Nacional", "Pedra Azul", "Xangri-lá", "Xangrila", "Vila Boa Vista", "Confisco", "Tijuco", "Estrela Dalva", "Bom Jesus", "Vale das Amendoeiras"] },
    { bpm: "18º BPM", cia: "283ª Cia", cidade: "Contagem", rede: "REDE: 2ª RPM / 18º BPM A", bairros: ["Petrolândia", "Sapucaias", "Tropical", "São Luiz", "Industrial São Luiz", "Beija-Flor", "Duque de Caxias", "Campo Alto"] },
    { bpm: "18º BPM", cia: "38ª Cia Esp.", cidade: "Contagem", rede: "REDE: 2ª RPM / 18º BPM A", bairros: ["Nova Contagem", "Ipê Amarelo", "Vila Renascer", "Retiro", "Vila Nova Esperança", "Estância do Hibisco", "Icaivera", "Darcy Ribeiro"] },
    // 39º BPM (Contagem - 2ª RPM) — Rede A
    { bpm: "39º BPM", cia: "", cidade: "Contagem", rede: "REDE: 2ª RPM / 39º BPM A", bairros: ["Eldorado", "Industrial", "Riacho das Pedras", "Novo Riacho", "Inconfidentes", "Agua Branca", "Água Branca", "Cidade Industrial", "Amazonas", "Bandeirantes", "Flamengo", "Monte Castelo", "Parque São João", "Santa Cruz Industrial"] },
    // 48º BPM (Ibirité - 2ª RPM) — Rede A
    { bpm: "48º BPM", cia: "", cidade: "Ibirité", rede: "REDE: 2ª RPM / 48º BPM A", bairros: ["Palmares", "Durval de Barros", "Centro", "Vila Ideal", "Cascata", "Sol Nascente"] }
  ];

  global.AzTerritoryLookup = {
    RADIO_REDE_BY_BPM: RADIO_REDE_BY_BPM,
    VERIFIED_BAIRROS_INDEX: VERIFIED_BAIRROS_INDEX,
    resolveRadioRedeForBpm: resolveRadioRedeForBpm
  };
})(typeof window !== "undefined" ? window : globalThis);
