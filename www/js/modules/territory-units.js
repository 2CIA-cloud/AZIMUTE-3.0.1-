/* AZIMUTE — js/modules/territory-units.js (Resolucao bairro/coordenada -> batalhao sem chute, unidades, 18o BPM, RMBH e Especializadas) */

        const AZIMUTE_HOSPITAIS_RMBH = [
            { id: "joao23", nome: "Hospital João XXIII (Referência Máxima Trauma)", lat: -19.9242, lon: -43.9317, routeUrl: "https://www.google.com/maps/dir/?api=1&destination=-19.9242,-43.9317&travelmode=driving" },
            { id: "hmc", nome: "Hosp. Municipal de Contagem (HMC)", lat: -19.9322, lon: -44.0758 },
            { id: "risoleta", nome: "Hosp. Risoleta Tolentino Neves (Venda Nova)", lat: -19.8195, lon: -43.9535 },
            { id: "odilon", nome: "Hosp. Municipal Odilon Behrens (BH)", lat: -19.9048, lon: -43.9482 },
            { id: "jk", nome: "Hosp. Júlia Kubitschek (Barreiro)", lat: -19.9897, lon: -44.0114 },
            { id: "betim", nome: "Hosp. Regional de Betim", lat: -19.9567, lon: -44.1925 }
        ];

        // Unidades Policiais (Batalhões e Companhias PMMG - funcionamento 24h)
        // Base na PMMG é "BSC" (Base de Segurança Comunitária) e NÃO é Unidade Policial (funciona apenas das 14:00 às 23:00)
        const AZIMUTE_UNIDADES_POLICIAIS = [
            { nome: "18º BPM • Sede / 133ª e 283ª Cia", endereco: "Av. João César de Oliveira, 5400 - Beatriz, Contagem", lat: -19.9162, lon: -44.0809, tipo: "unidade" },
            { nome: "131ª Cia PM (18º BPM - Ressaca)", endereco: "Rua Diamante, 950 - São Joaquim, Contagem", lat: -19.8885, lon: -44.0405, tipo: "unidade" },
            { nome: "BSC 18.131.1 • Praça do Divino (Base de Segurança Comunitária)", endereco: "Av. João Gomes Cardoso, 2244 - Jardim Laguna, Contagem", lat: -19.8842, lon: -44.0358, tipo: "bsc" },
            { nome: "BSC 18.131.3 • Shopping Contagem (Base de Segurança Comunitária)", endereco: "Av. Severino Ballesteros, 850 - São Joaquim, Contagem", lat: -19.8788, lon: -44.0321, tipo: "bsc" },
            { nome: "BSC Praça Silviano Brandão (Base de Segurança Comunitária)", endereco: "Praça Silviano Brandão - Centro, Contagem", lat: -19.9160, lon: -44.0858, tipo: "bsc" },
            { nome: "BSC Praça do Petrolândia (Base de Segurança Comunitária)", endereco: "Praça do Petrolândia - Petrolândia, Contagem", lat: -19.9340, lon: -44.1180, tipo: "bsc" },
            { nome: "38ª Cia PM Especial (18º BPM - Nova Contagem)", endereco: "Rua Maria José Chiodi, 960 - Nova Contagem", lat: -19.8350, lon: -44.1480, tipo: "unidade" },
            { nome: "BSC 18.38.1 • Nova Contagem (Base de Segurança Comunitária)", endereco: "Av. VP-1, 1375 - Nova Contagem", lat: -19.8312, lon: -44.1510, tipo: "bsc" },
            { nome: "39ª Cia PM (18º BPM - Kennedy / Ceasa)", endereco: "Av. Carandaí - Kennedy / Posto Ceasa, Contagem", lat: -19.8690, lon: -44.0430, tipo: "unidade" },
            { nome: "Batalhão GER (2ª RPM - Contagem)", endereco: "Rua Iguaçu, 233 - São Joaquim, Contagem", lat: -19.8895, lon: -44.0390, tipo: "unidade" },
            { nome: "39º BPM (Industrial / Eldorado - Contagem)", endereco: "Rua Tiradentes, 2750 - Industrial, Contagem", lat: -19.9540, lon: -44.0320, tipo: "unidade" },
            { nome: "66º BPM (Betim - Divisa 18º BPM)", endereco: "Rua Barão do Rio Branco, 235 - Centro, Betim", lat: -19.9610, lon: -44.1350, tipo: "unidade" },
            { nome: "33º BPM (Betim)", endereco: "Rua Conceição Rosa Lima, 455 - Angola, Betim", lat: -19.9670, lon: -44.1980, tipo: "unidade" },
            { nome: "40º BPM (Ribeirão das Neves)", endereco: "Rodovia LMG-806, KM 04 - Fazenda Castro, Neves", lat: -19.7670, lon: -44.0860, tipo: "unidade" },
            { nome: "48º BPM (Ibirité)", endereco: "Av. Marechal Hermes, 228 - Durval de Barros, Ibirité", lat: -20.0210, lon: -44.0580, tipo: "unidade" },
            { nome: "5º BPM / BEPE / BPChq (Gameleira - BH)", endereco: "Av. Amazonas, 6455 - Gameleira, BH", lat: -19.9320, lon: -43.9930, tipo: "unidade" },
            { nome: "BPTran / BPMRv (Gameleira - BH)", endereco: "Av. Amazonas, 6227 - Gameleira, BH", lat: -19.9310, lon: -43.9910, tipo: "unidade" },
            { nome: "34º BPM (Caiçara / Pampulha - BH)", endereco: "Av. Américo Vespúcio, 2391 - Caiçara, BH", lat: -19.9032, lon: -43.9636, tipo: "unidade" },
            { nome: "Batalhão ROTAM (Centro - BH)", endereco: "Av. do Contorno, 777 - Centro, BH", lat: -19.9142, lon: -43.9378, tipo: "unidade" },
            { nome: "1º BPM (Santa Efigênia - BH)", endereco: "Praça Floriano Peixoto, s/n - Santa Efigênia, BH", lat: -19.9220, lon: -43.9240, tipo: "unidade" },
            { nome: "16º BPM (Santa Tereza / Horto - BH)", endereco: "Rua Tenente Vitorino, 71 - Santa Tereza, BH", lat: -19.9083, lon: -43.9178, tipo: "unidade" },
            { nome: "22º BPM (Santa Lúcia - BH)", endereco: "Av. Arthur Bernardes, 1337 - Santa Lúcia, BH", lat: -19.9460, lon: -43.9300, tipo: "unidade" },
            { nome: "41º BPM (Barreiro - BH)", endereco: "Av. Afonso Vaz de Melo, 650 - Barreiro, BH", lat: -19.9760, lon: -44.0180, tipo: "unidade" },
            { nome: "13º BPM (Planalto - BH)", endereco: "Av. Dr. Cristiano Guimarães, 2300 - Planalto, BH", lat: -19.8320, lon: -43.9450, tipo: "unidade" },
            { nome: "49º BPM (Venda Nova - BH)", endereco: "Av. Érico Veríssimo, 561 - São João Batista, BH", lat: -19.8140, lon: -43.9680, tipo: "unidade" },
            { nome: "Batalhão ROCCA (Rondas Ostensivas com Cães) PMMG", endereco: "Rua Padre Feijó, 917 — Vera Cruz, Belo Horizonte - MG, CEP 30285-350", telefone: "(31) 2123-1622", bairro: "Vera Cruz", lat: -19.914688, lon: -43.895495, tipo: "unidade" },
            { nome: "Batalhão de Operações Policiais Especiais - BOPE PMMG", endereco: "Rua Engenheiro Felipe Caldas, 510 — Gameleira, Belo Horizonte - MG, CEP 30510-060", bairro: "Gameleira", lat: -19.933922, lon: -43.984234, tipo: "unidade" },
            { nome: "RCAT Cavalaria (Prado - BH)", endereco: "Rua Platina, 580 - Prado, BH", lat: -19.9240, lon: -43.9640, tipo: "unidade" }
        ];

        // Regra de horário das BSCs (Base de Segurança Comunitária):
        // Das 14:00 às 23:00 (inclusive): BSCs ativas.
        // Das 23:01 às 13:59 (fora do horário): ignora todas as BSCs e considera apenas Unidades Policiais (Batalhão ou Companhia).
        function isAzimuteBscActiveNow(nowDate = new Date()) {
            const totalMins = nowDate.getHours() * 60 + nowDate.getMinutes();
            return totalMins >= (14 * 60) && totalMins <= (23 * 60);
        }

        const AZIMUTE_PONTOS_ABASTECIMENTO = [
            { nome: "18º BPM (Sede Contagem)", endereco: "Av. João César de Oliveira, 5400 - Beatriz, Contagem", lat: -19.9162, lon: -44.0809 },
            { nome: "2º Batalhão de Bombeiros (2º BBM)", endereco: "Av. João César de Oliveira, 3744 - Eldorado, Contagem", lat: -19.9298, lon: -44.0542 },
            { nome: "Posto ALE (ZQC Padre Feijó - Apoio 131ª Cia)", endereco: "Av. João Gomes Cardoso, 1366 - Jardim Laguna, Contagem", lat: -19.8868, lon: -44.0381 },
            { nome: "40º BPM (Ribeirão das Neves)", endereco: "Rodovia LMG-806, KM 04 - Fazenda Castro, Neves", lat: -19.7670, lon: -44.0860 },
            { nome: "Batalhão ROTAM (CME - 1ª RPM)", endereco: "Av. do Contorno, 777 - Centro, BH", lat: -19.9142, lon: -43.9378 },
            { nome: "5º BPM (Sede Gameleira • Horário Comercial)", endereco: "Av. Amazonas, 6455 - Gameleira, BH", lat: -19.9320, lon: -43.9930 },
            { nome: "34º BPM (Sede Caiçara - 1ª RPM)", endereco: "Av. Américo Vespúcio, 2391 - Caiçara, BH", lat: -19.9032, lon: -43.9636 },
            { nome: "1º BPM (Sede Santa Efigênia - 1ª RPM)", endereco: "Praça Floriano Peixoto, s/n - Santa Efigênia, BH", lat: -19.9220, lon: -43.9240 },
            { nome: "16º BPM (Sede Santa Tereza - 1ª RPM)", endereco: "Rua Tenente Vitorino, 71 - Santa Tereza, BH", lat: -19.9083, lon: -43.9178 },
            { nome: "22º BPM (Sede Santa Lúcia - 1ª RPM)", endereco: "Av. Arthur Bernardes, 1337 - Santa Lúcia, BH", lat: -19.9460, lon: -43.9300 },
            { nome: "13º BPM (Sede Planalto - 1ª RPM)", endereco: "Av. Dr. Cristiano Guimarães, 2300 - Planalto, BH", lat: -19.8320, lon: -43.9450 }
        ];

        const AZIMUTE_AREAS_RADIO = [
            { unidade: "18º BPM • 133ª Cia (Sede/Centro Contagem)", rede: "REDE: 2ª RPM / 18º BPM A", lat: -19.9162, lon: -44.0809 },
            { unidade: "18º BPM • 131ª Cia (Ressaca / Laguna)", rede: "REDE: 2ª RPM / 18º BPM A", lat: -19.8885, lon: -44.0405 },
            { unidade: "18º BPM • 39ª Cia (Nacional / Ceasa)", rede: "REDE: 2ª RPM / 18º BPM A", lat: -19.8690, lon: -44.0430 },
            { unidade: "18º BPM • 283ª Cia (Petrolândia)", rede: "REDE: 2ª RPM / 18º BPM A", lat: -19.9340, lon: -44.1180 },
            { unidade: "18º BPM • 38ª Cia Esp. (Nova Contagem)", rede: "REDE: 2ª RPM / 18º BPM A", lat: -19.8350, lon: -44.1480 },
            { unidade: "39º BPM (Industrial / Eldorado - Contagem)", rede: "REDE: 2ª RPM / 39º BPM A", lat: -19.9540, lon: -44.0320 },
            { unidade: "66º BPM (Betim - Divisa 18º BPM)", rede: "REDE: 2ª RPM / 66º BPM B", lat: -19.9610, lon: -44.1350 },
            { unidade: "33º BPM (Betim Centro)", rede: "REDE: 2ª RPM / 33º BPM B", lat: -19.9670, lon: -44.1980 },
            { unidade: "40º BPM (Ribeirão das Neves)", rede: "REDE: 2ª RPM / 40º BPM A", lat: -19.7670, lon: -44.0860 },
            { unidade: "48º BPM (Ibirité)", rede: "REDE: 2ª RPM / 48º BPM A", lat: -20.0210, lon: -44.0580 },
            { unidade: "5º BPM (BH Oeste / Gameleira / Arena MRV)", rede: "REDE: 1ª RPM / 5º BPM A", lat: -19.9320, lon: -43.9930 },
            { unidade: "34º BPM (BH Noroeste / Pampulha / Mineirão)", rede: "REDE: 1ª RPM / 34º BPM B", lat: -19.9032, lon: -43.9636 },
            { unidade: "16º BPM (BH Leste / Horto / Independência)", rede: "REDE: 1ª RPM / 16º BPM A", lat: -19.9083, lon: -43.9178 },
            { unidade: "22º BPM (BH Centro-Sul / Aglomerados)", rede: "REDE: 1ª RPM / 22º BPM A", lat: -19.9460, lon: -43.9300 },
            { unidade: "1º BPM (BH Centro / Santa Efigênia)", rede: "REDE: 1ª RPM / 1º BPM A", lat: -19.9220, lon: -43.9350 },
            { unidade: "41º BPM (BH Barreiro)", rede: "REDE: 1ª RPM / 41º BPM B", lat: -19.9760, lon: -44.0180 },
            { unidade: "13º BPM (BH Planalto / Norte)", rede: "REDE: 1ª RPM / 13º BPM A", lat: -19.8320, lon: -43.9450 },
            { unidade: "49º BPM (BH Venda Nova)", rede: "REDE: 1ª RPM / 49º BPM B", lat: -19.8140, lon: -43.9680 }
        ];

        let azimuteWatchId = null;
        let azimuteLastGeoLat = null;
        let azimuteLastGeoLon = null;
        let azimuteLastLookupTime = 0;
        let azimuteLastWeatherTime = 0;
        let azimuteLastStreet = "Sincronizando endereço via satélite...";
        let azimuteCurrentSuburb = "";
        let azimuteCurrentCity = "";

        // Base verificada de jurisdição Bairro -> Batalhão/Cia/Rede (consulta prioritária em AZIMUTE_DB e fallback apenas nesta base verificada, nunca por chute de distância)
        const AZIMUTE_VERIFIED_BAIRROS_INDEX = (window.AzTerritoryLookup && Array.isArray(window.AzTerritoryLookup.VERIFIED_BAIRROS_INDEX))
            ? window.AzTerritoryLookup.VERIFIED_BAIRROS_INDEX
            : [
            // 22º BPM (Belo Horizonte - 1ª RPM)
            { bpm: "22º BPM", cia: "124ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 22º BPM A", bairros: ["Morro do Papagaio", "Santa Lúcia", "Santo Antônio", "Belvedere", "Santa Rita de Cássia", "Vila Barragem Santa Lúcia", "Vila Estrela", "Cidade Jardim", "São Bento", "São Pedro"] },
            { bpm: "22º BPM", cia: "125ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 22º BPM A", bairros: ["Morro das Pedras", "Prado", "Nova Suíça", "Nova Suica", "Nova Suíssa", "Nova Suissa", "Gutierrez", "Calafate", "Vila Santa Sofia", "Vila São Jorge", "Vila Leonina", "Jardim América", "Nova Granada", "Barroca", "Grajaú"] },
            { bpm: "22º BPM", cia: "127ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 22º BPM A", bairros: ["Aglomerado da Serra", "Serra", "Sion", "Cruzeiro", "Vila Nossa Senhora de Fátima", "Vila Marçola", "Vila Marcola", "Vila Santana do Cafezal", "Mangabeiras", "São Lucas", "Carmo", "Anchieta"] },
            { bpm: "22º BPM", cia: "128ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 22º BPM A", bairros: ["Alto Vera Cruz", "Paraíso", "Saudade", "Esplanada", "Conjunto Taquaril", "Taquaril", "Santa Efigênia", "Pompéia"] },
            // 5º BPM (Belo Horizonte - 1ª RPM - Cias oficiais conforme PDF)
            { bpm: "5º BPM", cia: "10ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 5º BPM A", bairros: ["Gameleira", "Nova Gameleira", "Califórnia", "Conjunto Califórnia", "Camargos", "Dom Bosco", "Madre Gertrudes", "Minas Brasil", "Nova Cintra", "Salgado Filho", "Betânia", "Cabana", "Cabana do Pai Tomás", "Estrela do Oriente", "Palmeiras", "Cinquentenário", "Vista Alegre", "Vila Oeste", "Conjunto Pongelupe", "Oeste"] },
            { bpm: "5º BPM", cia: "126ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 5º BPM A", bairros: ["Estoril", "Buritis", "Buritis A", "Buritis B", "Havaí", "Havai", "Estrela Dalva", "Olhos d'Água", "Olhos d Agua", "Pilar", "Ventosa", "Jardim América A", "Jardim América B"] },
            // 1º BPM (Belo Horizonte - 1ª RPM - Cias oficiais conforme PDF)
            { bpm: "1º BPM", cia: "3ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 1º BPM A", bairros: ["Área Hospitalar", "Area Hospitalar", "Funcionários", "Funcionarios", "Floresta"] },
            { bpm: "1º BPM", cia: "4ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 1º BPM A", bairros: ["Savassi", "Boa Viagem", "Lourdes"] },
            { bpm: "1º BPM", cia: "5ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 1º BPM A", bairros: ["Barro Preto", "Santo Agostinho", "Assembleia"] },
            { bpm: "1º BPM", cia: "6ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 1º BPM A", bairros: ["Centro", "Hipercentro", "Terminal Rodoviário", "Praça Sete", "Mercado Central"] },
            // 16º BPM (Belo Horizonte - 1ª RPM - Cias conforme base consolidada)
            { bpm: "16º BPM", cia: "20ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 16º BPM A", bairros: ["Sagrada Família", "Santa Tereza", "Colégio Batista", "Horto", "Horto Florestal", "Cachoeirinha", "Silveira", "Concórdia", "Bernardo Vasconcelos", "Graça", "Bairro da Graça", "Renascença", "Nova Floresta"] },
            { bpm: "16º BPM", cia: "22ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 16º BPM A", bairros: ["São Paulo", "Vila São Paulo", "Andiroba", "Goiânia", "Santa Cruz", "Fernão Dias", "Penha", "Dom Joaquim", "Ipiranga", "Palmares", "Pirajá", "Maria Goretti", "São Marcos", "Ipê", "Maria Virgínia"] },
            { bpm: "16º BPM", cia: "23ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 16º BPM A", bairros: ["Cidade Nova", "Casa Branca", "União", "Vila de Sá", "Boa Vista", "Nova Vista", "Alberto Cintra", "São Geraldo", "Santa Inês"] },
            { bpm: "16º BPM", cia: "24ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 16º BPM A", bairros: ["Jardim Vitória", "São Gabriel", "Ribeiro de Abreu", "Nazaré", "Paulo VI", "Capitão Eduardo", "Beija-Flor", "Pousada Santo Antônio", "Vitória", "Ouro Minas", "Dom Silvério", "Vista do Sol", "Conjunto Ribeiro de Abreu", "Beira Linha", "Belmonte", "Acaiaca", "Vila Red Bull", "Conjunto Paulo VI", "Montes Claros", "Vila da Luz"] },
            // 34º BPM (Belo Horizonte - 1ª RPM - Cias oficiais conforme PDF)
            { bpm: "34º BPM", cia: "8ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 34º BPM B", bairros: ["Glória", "Gloria", "Pindorama", "Alípio de Melo", "Alipio de Melo", "São José", "Sao Jose", "São Salvador", "Sao Salvador", "Castelo", "Serrano", "Tijuca", "Sarandi"] },
            { bpm: "34º BPM", cia: "9ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 34º BPM B", bairros: ["Carlos Prates", "Coração Eucarístico", "Coracao Eucaristico", "Caiçara", "Caiçaras", "Caicara", "Caicaras", "Padre Eustáquio", "Padre Eustaquio", "João Pinheiro", "Joao Pinheiro", "Jardim Montanhês", "Jardim Montanhes", "Praça São Vicente", "Praca Sao Vicente", "Praça Geraldo Torres", "Praca Geraldo Torres", "Três Pontas", "Tres Pontas", "Dom Cabral"] },
            { bpm: "34º BPM", cia: "17ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 34º BPM B", bairros: ["Santa Terezinha", "Ouro Preto", "Bandeirantes", "Pampulha", "São Luiz", "Sao Luiz", "São Luís", "Sao Luis", "Julita Nogueira Soares", "Conceição do Mato Dentro", "Conceicao do Mato Dentro", "Confisco", "Paquetá", "Paqueta", "Jardim Alvorada", "São Francisco", "Sao Francisco", "Mineirão", "Mineirao", "Parque Ecológico", "Parque Ecologico", "Aeroporto", "Engenho Nogueira", "Braúnas", "Braunas", "Garças", "Garcas", "Trevo"] },
            { bpm: "34º BPM", cia: "21ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 34º BPM B", bairros: ["Pedreira Prado Lopes", "PPL", "Pedreira Prado Lopes (PPL)", "Ermelinda", "Aparecida", "Lagoinha", "Pinheiros", "Vila dos Pinheiros", "Sumaré", "Sumare", "Sunare", "Santo André", "Santo Andre", "Bonfim", "Bom Jesus", "Pedro II", "Nova Esperança", "Nova Esperanca", "São Cristóvão", "Sao Cristovao", "Indaiá", "Indaia"] },
            // 41º BPM (Belo Horizonte - 1ª RPM - Cias oficiais conforme PDF)
            { bpm: "41º BPM", cia: "11ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 41º BPM B", bairros: ["Barreiro", "Barreiro de Baixo", "Barreiro de Cima", "Cardoso", "Diamante", "Vila Cemig", "Bairro das Indústrias", "Olaria", "Marieta I", "Bonsucesso", "Araguaia", "Flávio de Oliveira", "Alta Tensão", "Santa Margarida", "Átila de Paiva", "Flávio Marques Lisboa", "Teixeira Dias", "Milionários", "Novo das Indústrias", "Santa Helena", "Miramar"] },
            { bpm: "41º BPM", cia: "12ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 41º BPM B", bairros: ["Vila Pinho", "Vale do Jatobá", "Tirol", "Lindéia", "Lindeia", "Independência", "Itaipu", "Vila Batik", "Conjunto Jatobá", "CDI Jatobá", "João Paulo II", "Mangueiras", "Ernesto Nascimento", "Petrópolis", "Santa Cecília", "Jardim do Vale", "Jatobá", "Regina", "Marilândia"] },
            // 13º BPM (Belo Horizonte - 1ª RPM)
            { bpm: "13º BPM", cia: "", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 13º BPM A", bairros: ["Planalto", "Guarani", "Tupi", "Aarão Reis", "Floramar", "Heliópolis", "Jaqueline", "Jardim Guanabara", "Providência", "São Bernardo", "Vila Clóris"] },
            // 49º BPM (Belo Horizonte - 1ª RPM - Cias oficiais conforme PDF)
            { bpm: "49º BPM", cia: "14ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 49º BPM B", bairros: ["Venda Nova", "Jardim dos Comerciários", "Jardim Comerciários", "Letícia", "Leticia", "Serra Verde", "Mantiqueira", "Cenáculo", "Cenaculo", "São João Batista", "Rio Branco", "Piratininga"] },
            { bpm: "49º BPM", cia: "15ª Cia", cidade: "Belo Horizonte", rede: "REDE: 1ª RPM / 49º BPM B", bairros: ["Jardim Leblon", "Céu Azul", "Ceu Azul", "Santa Amélia", "Santa Amelia", "Santa Mônica", "Santa Monica", "Enseada das Garças", "Copacabana"] },
            // 18º BPM (Contagem - 2ª RPM)
            { bpm: "18º BPM", cia: "133ª Cia", cidade: "Contagem", rede: "REDE: 2ª RPM / 18º BPM A", bairros: ["Centro", "Sede", "Fonte Grande", "Nossa Senhora do Carmo", "Bernardo Monteiro", "Alvorada", "Camilo Alves", "Santa Helena", "Colonial", "Praia", "Três Barras"] },
            { bpm: "18º BPM", cia: "131ª Cia", cidade: "Contagem", rede: "REDE: 2ª RPM / 18º BPM A", bairros: ["Ressaca", "Laguna", "Cabral", "Arpoador", "São Joaquim", "Candida Ferreira", "Guanabara", "Colorado", "Oitis", "Morada Nova"] },
            { bpm: "18º BPM", cia: "39ª Cia", cidade: "Contagem", rede: "REDE: 2ª RPM / 18º BPM A", bairros: ["Nacional", "Pedra Azul", "Xangri-lá", "Xangrila", "Vila Boa Vista", "Confisco", "Tijuco", "Estrela Dalva", "Bom Jesus", "Vale das Amendoeiras"] },
            { bpm: "18º BPM", cia: "283ª Cia", cidade: "Contagem", rede: "REDE: 2ª RPM / 18º BPM A", bairros: ["Petrolândia", "Sapucaias", "Tropical", "São Luiz", "Industrial São Luiz", "Beija-Flor", "Duque de Caxias", "Campo Alto"] },
            { bpm: "18º BPM", cia: "38ª Cia Esp.", cidade: "Contagem", rede: "REDE: 2ª RPM / 18º BPM A", bairros: ["Nova Contagem", "Ipê Amarelo", "Vila Renascer", "Retiro", "Vila Nova Esperança", "Estância do Hibisco", "Icaivera", "Darcy Ribeiro"] },
            // 39º BPM (Contagem - 2ª RPM)
            { bpm: "39º BPM", cia: "", cidade: "Contagem", rede: "REDE: 2ª RPM / 39º BPM A", bairros: ["Eldorado", "Industrial", "Riacho das Pedras", "Novo Riacho", "Inconfidentes", "Agua Branca", "Água Branca", "Cidade Industrial", "Amazonas", "Bandeirantes", "Flamengo", "Monte Castelo", "Parque São João", "Santa Cruz Industrial"] }
        ];

        function azNormTerritoryName(s) {
            return String(s || '')
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-z0-9\s]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
        }

        function azStripTerritoryPrefix(s) {
            return azNormTerritoryName(s).replace(/^(bairro|vila|conjunto|aglomerado|jardim|parque)\s+/i, '').trim();
        }

        function azCityMatches(unitCity, queryCity) {
            const nc = azNormTerritoryName(queryCity);
            const nu = azNormTerritoryName(unitCity);
            if (!nc || !nu || nc === 'rmbh' || nu === 'rmbh') return true;
            return nu.includes(nc) || nc.includes(nu);
        }

        function resolveTerritorialJurisdiction(suburbStr, cityStr) {
            const rawSub = String(suburbStr || '').trim();
            const rawCity = String(cityStr || '').trim();
            const normSub = azNormTerritoryName(rawSub);
            const coreSub = azStripTerritoryPrefix(rawSub);

            if (!normSub) {
                return {
                    confirmed: false,
                    battalion: null,
                    cia: null,
                    rede: 'Aguardando GPS',
                    unidade: 'Aguardando confirmação de bairro/GPS',
                    headerLabel: 'Aguardando bairro/GPS'
                };
            }

            // 1. Consulta prioritária na base carregada (AZIMUTE_DB: dados.json, batalhao_22.json, etc.)
            if (typeof AZIMUTE_DB !== 'undefined' && AZIMUTE_DB) {
                const allUnits = Array.isArray(AZIMUTE_DB.all) && AZIMUTE_DB.all.length
                    ? AZIMUTE_DB.all
                    : [...(AZIMUTE_DB.rpm1 || []), ...(AZIMUTE_DB.rpm2 || [])];

                const normQueryCity = azNormTerritoryName(rawCity);
                const allowCrossCityPass = !normQueryCity || normQueryCity === 'rmbh' || normQueryCity === 'offline' || normQueryCity === 'regiao metropolitana';
                for (let pass = 0; pass < (allowCrossCityPass ? 2 : 1); pass++) {
                    for (const u of allUnits) {
                        if (pass === 0 && !azCityMatches(u.cidade, rawCity)) continue;
                        for (const c of (u.companhias || [])) {
                            const exactHit = (c.bairros || []).some(b => {
                                const nb = azNormTerritoryName(b);
                                const cb = azStripTerritoryPrefix(b);
                                return (nb && nb === normSub) || (cb && coreSub && cb === coreSub && nb.length >= 4);
                            });
                            if (exactHit) {
                                const ciaShort = (c.nome || '').replace(/\s*PM$/i, '').replace(/Companhia/i, 'Cia').replace(/ESPECIAL/i, 'Esp.').trim();
                                const redeVal = (window.AzTerritoryLookup && window.AzTerritoryLookup.resolveRadioRedeForBpm) ? window.AzTerritoryLookup.resolveRadioRedeForBpm(u.nome, u.rede_radio) : (u.rede_radio || ('REDE: ' + u.nome));
                                return {
                                    confirmed: true,
                                    battalion: u.nome,
                                    cia: ciaShort,
                                    rede: redeVal,
                                    unidade: (ciaShort ? (u.nome + ' • ' + ciaShort) : u.nome) + ' (' + rawSub + (rawCity ? ' - ' + rawCity : '') + ')',
                                    headerLabel: ciaShort ? (u.nome + ' — ' + ciaShort) : u.nome
                                };
                            }
                        }
                    }
                }
            }

            // 2. Consulta na tabela verificada de bairros (exige cidade quando informada para evitar colisão de homônimos)
            const normCityFallback = azNormTerritoryName(rawCity);
            const allowCrossCityFallback = !normCityFallback || normCityFallback === 'rmbh' || normCityFallback === 'offline' || normCityFallback === 'regiao metropolitana';
            for (let pass = 0; pass < (allowCrossCityFallback ? 2 : 1); pass++) {
                for (const entry of AZIMUTE_VERIFIED_BAIRROS_INDEX) {
                    if (pass === 0 && !azCityMatches(entry.cidade, rawCity)) continue;
                    const hit = entry.bairros.some(b => {
                        const nb = azNormTerritoryName(b);
                        const cb = azStripTerritoryPrefix(b);
                        return (nb && nb === normSub) || (cb && coreSub && cb === coreSub && nb.length >= 4);
                    });
                    if (hit) {
                        return {
                            confirmed: true,
                            battalion: entry.bpm,
                            cia: entry.cia,
                            rede: entry.rede,
                            unidade: (entry.cia ? (entry.bpm + ' • ' + entry.cia) : entry.bpm) + ' (' + rawSub + (rawCity ? ' - ' + rawCity : '') + ')',
                            headerLabel: entry.cia ? (entry.bpm + ' — ' + entry.cia) : entry.bpm
                        };
                    }
                }
            }

            // 3. Regra de incerteza: não inventar nem chutar outro batalhão
            return {
                confirmed: false,
                battalion: null,
                cia: null,
                rede: 'Não confirmada na base',
                unidade: 'Batalhão não consta na base (' + rawSub + (rawCity ? ' - ' + rawCity : '') + ')',
                headerLabel: 'Batalhão não consta na base'
            };
        }

        function azimuteCalcDistKm(lat1, lon1, lat2, lon2) {
            if (window.AzContracts && typeof window.AzContracts.haversineMeters === 'function') {
                return window.AzContracts.haversineMeters(lat1, lon1, lat2, lon2) / 1000;
            }
            const R = 6371;
            const dLat = (lat2 - lat1) * Math.PI / 180;
            const dLon = (lon2 - lon1) * Math.PI / 180;
            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                      Math.sin(dLon / 2) * Math.sin(dLon / 2);
            return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
        }

        // Calcula o tempo médio de deslocamento (em minutos) considerando fator viário urbano (~1.3x a distância linear)
        function calcEstimatedDriveMinutes(linearKm) {
            const roadKm = linearKm * 1.3;
            // Velocidade média estimada em deslocamento prioritário urbano: ~48 km/h (0.8 km/min)
            const mins = Math.max(1, Math.round(roadKm / 0.8));
            return { roadKm: roadKm.toFixed(1), mins: mins };
        }

        let azimuteCurrentClosestArea = { confirmed: false, battalion: null, cia: null, unidade: "Aguardando confirmação de bairro/GPS", rede: "Aguardando GPS", headerLabel: "Aguardando bairro/GPS" };
        const _azBattalionHysteresis = {
            active: null,
            candidateBattalion: null,
            candidateCount: 0,
            candidateSinceMs: 0,
            candidateLat: null,
            candidateLon: null
        };

        function applyBattalionHysteresis(resolved, lat, lon) {
            if (!resolved || !resolved.confirmed || !resolved.battalion) {
                return resolved;
            }
            const now = Date.now();
            const active = _azBattalionHysteresis.active;
            if (!active || !active.confirmed || !active.battalion) {
                _azBattalionHysteresis.active = Object.assign({}, resolved);
                _azBattalionHysteresis.candidateBattalion = null;
                _azBattalionHysteresis.candidateCount = 0;
                return resolved;
            }
            if (active.battalion === resolved.battalion) {
                _azBattalionHysteresis.active = Object.assign({}, resolved);
                _azBattalionHysteresis.candidateBattalion = null;
                _azBattalionHysteresis.candidateCount = 0;
                return resolved;
            }
            const curGps = window.azimuteCurrentGps || {};
            const speedMps = Number.isFinite(Number(curGps.speed)) ? Number(curGps.speed) : 0;
            const isFastMoving = speedMps >= 3.0;
            if (_azBattalionHysteresis.candidateBattalion !== resolved.battalion) {
                _azBattalionHysteresis.candidateBattalion = resolved.battalion;
                _azBattalionHysteresis.candidateCount = 1;
                _azBattalionHysteresis.candidateSinceMs = now;
                _azBattalionHysteresis.candidateLat = lat;
                _azBattalionHysteresis.candidateLon = lon;
                return Object.assign({}, active, { hysteresisHolding: true });
            }
            _azBattalionHysteresis.candidateCount += 1;
            const elapsedMs = now - _azBattalionHysteresis.candidateSinceMs;
            const distM = (Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(_azBattalionHysteresis.candidateLat) && Number.isFinite(_azBattalionHysteresis.candidateLon))
                ? azimuteCalcDistKm(_azBattalionHysteresis.candidateLat, _azBattalionHysteresis.candidateLon, lat, lon) * 1000
                : 0;
            const confirmedSwitch = isFastMoving
                ? (_azBattalionHysteresis.candidateCount >= 2 && (elapsedMs >= 10000 || distM >= 180))
                : (_azBattalionHysteresis.candidateCount >= 2);
            if (confirmedSwitch) {
                _azBattalionHysteresis.active = Object.assign({}, resolved);
                _azBattalionHysteresis.candidateBattalion = null;
                _azBattalionHysteresis.candidateCount = 0;
                return resolved;
            }
            return Object.assign({}, active, { hysteresisHolding: true });
        }
        window.azResetBattalionHysteresis = function () {
            _azBattalionHysteresis.active = null;
            _azBattalionHysteresis.candidateBattalion = null;
            _azBattalionHysteresis.candidateCount = 0;
            _azBattalionHysteresis.candidateSinceMs = 0;
        };

        // Resume o texto da Rede para a Barra de Status (ex: "REDE: 2ª RPM / 18º BPM A" -> "18º BPM A")
        function formatShortRedeName(fullRede) {
            if (!fullRede) return 'Aguardando GPS';
            if (/não confirmad|nao confirmad|aguardando/i.test(fullRede)) return fullRede;
            let s = fullRede.replace(/^REDE:\s*/i, '').trim();
            if (s.includes('/')) {
                s = s.split('/').pop().trim();
            }
            return s;
        }

        // Atualiza o indicador "GPS"na Barra de Status e no Cockpit do Modo GRID: VERDE, AMARELO, VERMELHO PISCANDO
        function bindStatusBarGpsButtonGestures() {
            const ind = document.getElementById('statusBarGpsIndicator');
            if (!ind || ind.dataset.azGpsGestureBound === '1') return;
            ind.dataset.azGpsGestureBound = '1';
            let holdTimer = null;
            let longPressFired = false;
            const clearHold = () => {
                if (holdTimer) {
                    clearTimeout(holdTimer);
                    holdTimer = null;
                }
            };
            ind.addEventListener('pointerdown', (ev) => {
                if (ev && ev.button !== undefined && ev.button !== 0) return;
                longPressFired = false;
                clearHold();
                holdTimer = setTimeout(() => {
                    holdTimer = null;
                    longPressFired = true;
                    try { if (navigator.vibrate) navigator.vibrate(25); } catch (_) {}
                    if (typeof window.openGeoConnectivitySubpage === 'function') {
                        window.openGeoConnectivitySubpage();
                    }
                }, 520);
            });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach((evtName) => {
                ind.addEventListener(evtName, clearHold);
            });
            ind.addEventListener('contextmenu', (ev) => {
                ev.preventDefault();
            });
            ind.addEventListener('click', (ev) => {
                if (longPressFired) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    longPressFired = false;
                    return;
                }
                if (typeof window.azRefreshGpsTelemetryNow === 'function') window.azRefreshGpsTelemetryNow();
                if (typeof window.openGpsTelemetryModal === 'function') window.openGpsTelemetryModal();
            });
        }
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', bindStatusBarGpsButtonGestures);
        } else {
            bindStatusBarGpsButtonGestures();
        }

        function setStatusBarGpsSignal(level) {
            const ind = document.getElementById('statusBarGpsIndicator');
            const gBadge = document.getElementById('gridGpsBadge');
            const gDot = document.getElementById('gridGpsDot');
            const gTxt = document.getElementById('gridGpsText');
            if (ind) {
                bindStatusBarGpsButtonGestures();
                ind.textContent = 'GPS';
                if (level === 'green') {
                    ind.className = 'min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-lg font-mono font-extrabold text-[12px] uppercase tracking-wider border bg-[var(--az-bg)] text-[#4ADE80] border-[#4ADE80]/70 shrink-0 transition-all cursor-pointer inline-flex items-center justify-center';
                    ind.title = 'GPS Bom • Toque: Telemetria GPS | Segure: Conectividade';
                } else if (level === 'yellow') {
                    ind.className = 'min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-lg font-mono font-extrabold text-[12px] uppercase tracking-wider border bg-[var(--az-bg)] text-[#FACC15] border-[#C5A869] shrink-0 transition-all cursor-pointer inline-flex items-center justify-center';
                    ind.title = 'GPS Moderado • Toque: Telemetria GPS | Segure: Conectividade';
                } else {
                    ind.className = 'min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-lg font-mono font-extrabold text-[12px] uppercase tracking-wider border bg-[#1C0C0C] text-[#F87171] border-red-500/80 animate-pulse shrink-0 transition-all cursor-pointer inline-flex items-center justify-center';
                    ind.title = 'GPS Sem Sinal / Offline • Toque: Telemetria GPS | Segure: Conectividade';
                }
            }
            if (gBadge && gDot && gTxt) {
                if (level === 'green') {
                    gBadge.className = 'px-2 py-0.5 rounded font-mono font-extrabold text-[12px] uppercase bg-[var(--az-bg)] text-[#4ADE80] border border-[#4ADE80]/60 flex items-center gap-1';
                    gDot.className = 'w-2 h-2 rounded-full bg-[#4ADE80] inline-block';
                    gTxt.textContent = 'GPS BOM';
                } else if (level === 'yellow') {
                    gBadge.className = 'px-2 py-0.5 rounded font-mono font-extrabold text-[12px] uppercase bg-[var(--az-bg)] text-[var(--az-text-secondary)] border border-[#C5A869] flex items-center gap-1';
                    gDot.className = 'w-2 h-2 rounded-full bg-[#C5A869] inline-block';
                    gTxt.textContent = 'GPS MOD';
                } else {
                    gBadge.className = 'px-2 py-0.5 rounded font-mono font-extrabold text-[12px] uppercase bg-[#1C0C0C] text-red-400 border border-red-500/70 animate-pulse flex items-center gap-1';
                    gDot.className = 'w-2 h-2 rounded-full bg-red-400 inline-block';
                    gTxt.textContent = 'SEM SINAL';
                }
            }
        }

        function setGpsOnlineState(isOnline, customLabel, accuracyMeters) {
            const badge = document.getElementById('hudGpsBadge');
            const dot = document.getElementById('hudGpsDot');
            const txt = document.getElementById('hudGpsStatusText');
            const hBadge = document.getElementById('homeGpsBadge');
            const hDot = document.getElementById('homeGpsDot');
            const hTxt = document.getElementById('homeGpsStatusText');

            if (isOnline && navigator.onLine !== false) {
                if (badge) badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold uppercase bg-emerald-950 text-emerald-400 border border-emerald-500/50';
                if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block shadow-[0_0_8px_#34d399]';
                if (txt) txt.textContent = customLabel || 'GPS';
                if (hBadge) hBadge.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[12px] font-extrabold uppercase bg-emerald-950 text-emerald-400 border border-emerald-500/50';
                if (hDot) hDot.className = 'w-2 h-2 rounded-full bg-emerald-400 inline-block shadow-[0_0_6px_#34d399]';
                if (hTxt) hTxt.textContent = 'GPS';

                if (typeof accuracyMeters === 'number') {
                    setStatusBarGpsSignal(accuracyMeters <= 30 ? 'green' : 'yellow');
                } else {
                    setStatusBarGpsSignal('green');
                }
            } else {
                if (badge) badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold uppercase bg-amber-950 text-amber-300 border border-amber-500/50';
                if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 inline-block';
                if (txt) txt.textContent = customLabel || 'GPS Offline (Cache Local)';
                if (hBadge) hBadge.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[12px] font-extrabold uppercase bg-amber-950 text-amber-300 border border-amber-500/50';
                if (hDot) hDot.className = 'w-2 h-2 rounded-full bg-amber-400 inline-block';
                if (hTxt) hTxt.textContent = 'GPS Offline';
                setStatusBarGpsSignal('red');
            }
        }

        function azCleanQthSegment(v) {
            if (v === null || v === undefined) return '';
            const s = String(v).trim();
            return (!s || /^(?:undefined|null|nan|n\/a|--)$/i.test(s)) ? '' : s;
        }

        function formatFullStatusBarQth(street, suburbRaw) {
            const cleanSt = azCleanQthSegment(street).replace(/^QTH:\s*/i, '').replace(/,\s*$/g, '').trim();
            if (!cleanSt) return '--';
            if (window.AzContracts && typeof window.AzContracts.formatUnifiedQthDisplay === 'function') {
                return window.AzContracts.formatUnifiedQthDisplay({
                    street: cleanSt,
                    suburb: azCleanQthSegment(suburbRaw)
                });
            }
            const cleanSuburbCity = azCleanQthSegment(suburbRaw)
                .replace(/\s*•\s*CEP:.*$/i, '')
                .split('•')
                .map(s => azCleanQthSegment(s))
                .filter(Boolean)
                .join(' - ');
            if (!cleanSuburbCity) return cleanSt;
            if (cleanSt.toLowerCase().includes(cleanSuburbCity.toLowerCase())) return cleanSt;
            return cleanSt + ' • ' + cleanSuburbCity;
        }
        window.azFormatUnifiedStatusQth = formatFullStatusBarQth;

        window.azResolveTerritoryBadge = function (suburbOrText, cityStr, lat, lng) {
            try {
                const rawText = String(suburbOrText || '').trim();
                const rawCity = String(cityStr || '').trim();
                if (rawText) {
                    const direct = resolveTerritorialJurisdiction(rawText, rawCity);
                    if (direct && direct.confirmed && direct.battalion) {
                        const ciaPart = direct.cia ? (' • ' + direct.cia) : '';
                        return {
                            bpm: direct.battalion,
                            cia: direct.cia || '',
                            label: direct.battalion + ciaPart
                        };
                    }
                    const normText = azNormTerritoryName(rawText);
                    let bestEntry = null;
                    let bestLen = 0;
                    for (const entry of AZIMUTE_VERIFIED_BAIRROS_INDEX) {
                        if (rawCity && !azCityMatches(entry.cidade, rawCity)) continue;
                        for (const b of (entry.bairros || [])) {
                            const nb = azNormTerritoryName(b);
                            if (nb.length >= 4 && normText.includes(nb) && nb.length > bestLen) {
                                bestLen = nb.length;
                                bestEntry = entry;
                            }
                        }
                    }
                    if (bestEntry) {
                        const ciaPart = bestEntry.cia ? (' • ' + bestEntry.cia) : '';
                        return {
                            bpm: bestEntry.bpm,
                            cia: bestEntry.cia || '',
                            label: bestEntry.bpm + ciaPart
                        };
                    }
                    const bpmMatch = rawText.match(/\b(\d{1,3})\s*[ºo°]?\s*BPM\b/i);
                    const ciaMatch = rawText.match(/\b(\d{1,3})\s*[ªa°]?\s*Cia(?:\s*Esp\.?)?\b/i);
                    if (bpmMatch) {
                        const bpmStr = bpmMatch[1] + 'º BPM';
                        const ciaStr = ciaMatch ? (ciaMatch[1] + 'ª Cia') : '';
                        return {
                            bpm: bpmStr,
                            cia: ciaStr,
                            label: ciaStr ? (bpmStr + ' • ' + ciaStr) : bpmStr
                        };
                    }
                }
                const lt = Number(lat);
                const ln = Number(lng);
                if (Number.isFinite(lt) && Number.isFinite(ln) && typeof AZIMUTE_UNIDADES_POLICIAIS !== 'undefined' && Array.isArray(AZIMUTE_UNIDADES_POLICIAIS)) {
                    let bestU = null;
                    let bestKm = 8;
                    for (const u of AZIMUTE_UNIDADES_POLICIAIS) {
                        const uLat = Number(u.lat);
                        const uLon = Number(u.lon !== undefined ? u.lon : u.lng);
                        if (!Number.isFinite(uLat) || !Number.isFinite(uLon)) continue;
                        const km = haversineKm(lt, ln, uLat, uLon);
                        const m = String(u.nome || '').match(/\b(\d{1,3})\s*[ºo°]?\s*BPM\b/i);
                        if (m && km < bestKm) {
                            bestKm = km;
                            bestU = m[1] + 'º BPM';
                        }
                    }
                    if (bestU) {
                        return { bpm: bestU, cia: '', label: bestU };
                    }
                }
            } catch (_) {}
            return null;
        };

        // Salva e restaura o último QTH válido no LocalStorage

        function azFormatDepArrClock(mins) {
            const m = Math.max(1, Math.round(Number(mins) || 5));
            const dep = new Date();
            const arr = new Date(dep.getTime() + m * 60000);
            const fmt = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            return 'Saída ' + fmt(dep) + ' → Chegada est. ' + fmt(arr);
        }

        function evaluateAzimuteHospitalRanking(lat, lon) {
            const prefId = (typeof localStorage !== 'undefined' && localStorage.getItem('az_hosp_pref_v1')) || 'auto';
            const ranked = AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS.map(h => {
                const linearKm = azimuteCalcDistKm(lat, lon, h.lat, h.lon);
                const est = calcEstimatedDriveMinutes(linearKm);
                const routeUrl = (typeof window.azBuildExternalNavUrl === 'function')
                    ? window.azBuildExternalNavUrl(h.lat, h.lon, h.nome)
                    : (h.routeUrl ? h.routeUrl : ('https://www.google.com/maps/dir/?api=1&destination=' + h.lat + ',' + h.lon + '&travelmode=driving'));
                return {
                    ...h,
                    linearKm,
                    roadKm: parseFloat(est.roadKm),
                    roadKmStr: est.roadKm,
                    mins: est.mins,
                    clockEta: azFormatDepArrClock(est.mins),
                    routeUrl
                };
            }).sort((a, b) => {
                const diff = a.linearKm - b.linearKm;
                // Critério de desempate imediato: Hospital João XXIII tem prioridade máxima
                if (Math.abs(diff) <= 0.15) {
                    if (a.id === 'joao23') return -1;
                    if (b.id === 'joao23') return 1;
                }
                return diff;
            });

            const closest = ranked[0];
            const joao23 = ranked.find(h => h.id === 'joao23') || closest;

            let indicated = closest;
            let usedJoao23PriorityRule = false;
            const diffRoadKm = joao23.roadKm - closest.roadKm;
            const diffLinearKm = joao23.linearKm - closest.linearKm;

            // REGRA DE SELECAO HOSPITALAR: Preferencial cadastrado pelo operador OU automatico mais proximo (prioridade Joao XXIII <= 3km)
            const customMatch = prefId && prefId !== 'auto' ? ranked.find(h => h.id === prefId) : null;
            if (customMatch) {
                indicated = customMatch;
                usedJoao23PriorityRule = false;
            } else if (closest.id === 'joao23') {
                indicated = joao23;
            } else if (diffRoadKm <= 3.0 || diffLinearKm <= 3.0) {
                indicated = joao23;
                usedJoao23PriorityRule = true;
            }

            // As demais opções permanecem em ordem estritamente crescente de distância
            const otherOptions = ranked.filter(h => h.id !== indicated.id).sort((a, b) => a.linearKm - b.linearKm);

            window._azLastIndicatedHospital = indicated;
            return {
                indicated,
                otherOptions,
                ranked,
                closest,
                usedJoao23PriorityRule,
                diffRoadKm: Math.max(0, diffRoadKm).toFixed(1)
            };
        }

        window.azOpenHospitalQuickRoute = function (sourceTag) {
            const cur = window.azimuteCurrentGps || null;
            const lat = (cur && Number.isFinite(Number(cur.lat))) ? Number(cur.lat) : -19.9191;
            const lon = (cur && Number.isFinite(Number(cur.lng))) ? Number(cur.lng) : -43.9386;
            const evalRes = evaluateAzimuteHospitalRanking(lat, lon);
            const target = evalRes && evalRes.indicated ? evalRes.indicated : AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS[0];
            if (!target) return { ok: false };
            const etaText = azFormatDepArrClock(target.mins) + ' (~' + target.mins + 'min • ' + target.roadKmStr + 'km)';
            const msg = 'Rota ' + target.nome + ' • ' + etaText;
            if (typeof window.showToast === 'function') {
                window.showToast(msg, 4500);
            } else if (window.AzTac && typeof window.AzTac.showToast === 'function') {
                window.AzTac.showToast(msg);
            }
            if (window.AzNexos && window.AzNexos.native && typeof window.AzNexos.native.openExternalNavigation === 'function') {
                window.AzNexos.native.openExternalNavigation(target.lat, target.lon, target.nome);
            } else if (typeof window.azBuildExternalNavUrl === 'function') {
                window.open(window.azBuildExternalNavUrl(target.lat, target.lon, target.nome), '_blank');
            } else {
                window.open(target.routeUrl, '_blank');
            }
            return { ok: true, target: target.nome, etaText, source: sourceTag || 'red_cross' };
        };

        window.azHandleRedCrossClick = function (ev, sourceTag) {
            if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
            if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
            window.azOpenHospitalQuickRoute(sourceTag || 'red_cross');
            return false;
        };

        function updateSaudeSmartHospitalComparison(lat, lon, closestArea) {
            if (!AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS || !AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS.length) return;

            const evalRes = evaluateAzimuteHospitalRanking(lat, lon);
            const ind = evalRes.indicated;
            const others = evalRes.otherOptions;

            // 1. Atualiza o Bloco "HOSPITAL INDICADO:"
            const tagEl = document.getElementById('saudeIndicatedTag');
            const distEl = document.getElementById('saudeIndicatedDistBadge');
            const nameEl = document.getElementById('saudeIndicatedName');
            const addrEl = document.getElementById('saudeIndicatedAddr');
            const reasonEl = document.getElementById('saudeIndicatedReasonText');
            const phoneBtn = document.getElementById('saudeIndicatedPhoneBtn');
            const phoneTxt = document.getElementById('saudeIndicatedPhoneText');
            const routeBtn = document.getElementById('saudeIndicatedRouteBtn');
            const headerSub = document.getElementById('saudeUnifiedHeaderSub');

            if (tagEl) tagEl.textContent = ind.selo || 'HOSPITAL INDICADO';
            if (distEl) distEl.textContent = '~' + ind.roadKmStr + ' km • ~' + ind.mins + ' min';
            if (nameEl) nameEl.textContent = ind.nome;
            if (addrEl) addrEl.textContent = String(ind.endereco || '').replace(/\s*\(Lat:[^)]+\)/gi, '').trim();
            if (phoneBtn && ind.telefone) {
                phoneBtn.href = 'tel:0' + ind.telefone.replace(/\D/g, '');
            }
            if (phoneTxt) phoneTxt.textContent = ind.telefone || '(31) 3239-9200';
            if (routeBtn) routeBtn.href = ind.routeUrl;
            if (headerSub) {
                headerSub.textContent = ind.nome + ' (~' + ind.roadKmStr + ' km)';
            }

            if (reasonEl) {
                if (ind.id === 'joao23' && evalRes.usedJoao23PriorityRule) {
                    reasonEl.textContent = 'Referência mais próxima para politrauma (a ~' + evalRes.diffRoadKm + ' km do ' + evalRes.closest.nome + ').';
                } else if (ind.id === 'joao23') {
                    reasonEl.textContent = 'Referência estadual em politrauma mais próxima no momento.';
                } else {
                    reasonEl.textContent = 'Unidade de referência mais próxima por GPS (~' + ind.roadKmStr + ' km).';
                }
            }

            // 2. Atualiza o Bloco "OUTRAS OPÇÕES:" em ordem crescente de distância
            const othersContainer = document.getElementById('saudeOtherHospitalsList');
            if (othersContainer) {
                othersContainer.innerHTML = others.map((h, idx) => {
                    const telClean = (h.telefone || '').replace(/\D/g, '');
                    const cleanAddr = String(h.endereco || '').replace(/\s*\(Lat:[^)]+\)/gi, '').trim();
                    return `
                        <div class="bg-[var(--az-bg)] p-3.5 rounded-xl flex flex-col justify-between gap-3 font-sans">
                            <div class="flex items-start justify-between gap-2.5">
                                <div class="min-w-0 flex-1 space-y-0.5">
                                    <span class="text-[12px] font-semibold text-[var(--az-text-secondary)] block">${idx + 1}º • ${h.selo || 'Referência Regional'}</span>
                                    <h4 class="text-sm font-bold text-[var(--az-text-primary)] leading-snug">${h.nome}</h4>
                                    <p class="text-xs text-gray-400 leading-snug">${cleanAddr}</p>
                                </div>
                                <span class="text-xs font-bold text-[var(--az-text-secondary)] bg-[var(--az-surface)] px-2.5 py-1 rounded-lg shrink-0 whitespace-nowrap">~${h.roadKmStr} km • ~${h.mins} min</span>
                            </div>
                            <div class="pt-2 border-t border-[rgba(255,255,255,0.07)] flex items-center justify-between gap-2 text-xs">
                                ${telClean ? `<a href="tel:0${telClean}" class="px-3 py-1.5 rounded-lg bg-[#1C1C1F] text-gray-200 font-semibold inline-flex items-center gap-1.5"><i data-lucide="phone" class="w-3.5 h-3.5 text-[var(--az-text-secondary)]"></i><span>${h.telefone}</span></a>` : '<span></span>'}
                                <a href="${h.routeUrl}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 bg-[#1C1C1F] text-[var(--az-text-secondary)] rounded-lg font-semibold inline-flex items-center gap-1.5">
                                    <i data-lucide="navigation" class="w-3.5 h-3.5"></i>
                                    <span>Abrir no Maps</span>
                                </a>
                            </div>
                        </div>
                    `;
                }).join('');
                if (typeof lucide !== 'undefined') lucide.createIcons();
            }

            // Mantém elementos ocultos de compatibilidade atualizados
            const refNameEl = document.getElementById('saudeRefHospName');
            const closestNameEl = document.getElementById('saudeClosestHospName');
            if (refNameEl) refNameEl.textContent = ind.nome;
            if (closestNameEl) closestNameEl.textContent = ind.nome;
        }

        function updateOfflineProximityData(lat, lon, acc) {
            // 1. Hospital Indicado pela Regra Unificada (GPS contínuo + Prioridade João XXIII até 3 km, sem HPM como trauma)
            const hospEval = evaluateAzimuteHospitalRanking(lat, lon);
            const closestHosp = hospEval.indicated;
            const minHospDist = closestHosp.linearKm;
            const driveEst = { roadKm: closestHosp.roadKmStr, mins: closestHosp.mins };
            const hospUrl = closestHosp.routeUrl;

            const hNameEl = document.getElementById('hudClosestHospital');
            const hDistEl = document.getElementById('hudClosestHospitalDist');
            const miniBtn = document.getElementById('hudBtnHospRouteMini');
            const hospClock = closestHosp.clockEta || azFormatDepArrClock(driveEst.mins);
            if (hNameEl) hNameEl.textContent = closestHosp.nome;
            if (hDistEl) hDistEl.textContent = 'Distância: ~' + driveEst.roadKm + 'km • ~' + driveEst.mins + 'min • ' + hospClock;
            if (miniBtn) {
                miniBtn.classList.remove('hidden');
                miniBtn.href = hospUrl;
            }

            // 2. Canaleta de Rádio e Batalhão pela jurisdição real do bairro (com histerese anti-oscilação em divisas)
            const rawJurisdiction = resolveTerritorialJurisdiction(azimuteCurrentSuburb, azimuteCurrentCity);
            const resolvedJurisdiction = applyBattalionHysteresis(rawJurisdiction, lat, lon);
            const closestArea = {
                confirmed: resolvedJurisdiction.confirmed,
                battalion: resolvedJurisdiction.battalion,
                cia: resolvedJurisdiction.cia,
                unidade: resolvedJurisdiction.unidade,
                rede: resolvedJurisdiction.rede,
                headerLabel: resolvedJurisdiction.headerLabel,
                lat: lat,
                lon: lon
            };
            // Hook público para troca de área de batalhão via GPS (pronto para acoplar áudios de voz futuramente)
            if (typeof window.onBattalionAreaChange !== 'function') {
                window.onBattalionAreaChange = function(novoBatalhao, anterior, novaRede) {
                    const shortR = typeof formatShortRedeName === 'function' ? formatShortRedeName(novaRede) : (novaRede || novoBatalhao);
                    const msg = 'Mudança de área: ' + novoBatalhao + ' (' + shortR + ') — Modular rádio HT';
                    if (typeof showToast === 'function') {
                        showToast(msg, 4200);
                    }
                    try {
                        window.dispatchEvent(new CustomEvent('azimute:battalion-change', {
                            detail: { novoBatalhao, anterior, novaRede: shortR, timestamp: Date.now() }
                        }));
                    } catch (_) {}
                };
            }
            if (closestArea.confirmed && closestArea.battalion) {
                if (window._azLastConfirmedBattalion && window._azLastConfirmedBattalion !== closestArea.battalion) {
                    window.onBattalionAreaChange(closestArea.battalion, window._azLastConfirmedBattalion, closestArea.rede);
                }
                window._azLastConfirmedBattalion = closestArea.battalion;
            }

            const nowDt = new Date();
            const dtCompact = nowDt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + nowDt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            const rChanEl = document.getElementById('hudRadioChannel');
            const rAreaEl = document.getElementById('hudUnitArea');
            const rCiaBpmBadge = document.getElementById('hudLocationCiaBpmBadge');
            const hudUnitLineEl = document.getElementById('azHudUnitNetLine');
            const hudStreetLineEl = document.getElementById('azHudStreetLine');
            if (rChanEl && rChanEl.textContent !== closestArea.rede) rChanEl.textContent = closestArea.rede;
            if (rAreaEl) {
                rAreaEl.textContent = (closestArea.battalion && closestArea.cia)
                    ? (closestArea.battalion + ' — ' + closestArea.cia)
                    : closestArea.unidade;
            }
            if (hudUnitLineEl) {
                const bpmCiaTxt = (closestArea.confirmed && closestArea.battalion)
                    ? (closestArea.cia ? (closestArea.battalion + ' • ' + closestArea.cia) : closestArea.battalion)
                    : formatShortRedeName(closestArea.rede);
                hudUnitLineEl.textContent = bpmCiaTxt + ' • ' + dtCompact;
            }
            if (hudStreetLineEl && azimuteLastStreet) {
                hudStreetLineEl.textContent = formatFullStatusBarQth(azimuteLastStreet, [azimuteCurrentSuburb, azimuteCurrentCity].filter(Boolean).join(' • '));
            }
            if (rCiaBpmBadge) {
                const _nextBadge795 = (closestArea.confirmed && closestArea.battalion && closestArea.cia) ? (closestArea.battalion + ' — ' + closestArea.cia) : closestArea.headerLabel; if (rCiaBpmBadge.textContent !== _nextBadge795) rCiaBpmBadge.textContent = _nextBadge795;

            }

            // Atualiza também os 2 Quadros de Resumo no Topo da Tela Inicial
            // Atualiza bloco QTH ao vivo (#azMapBottomQthCard) sem trava rígida de precisão
            const mapLiveQthEl = document.getElementById('azMapLiveQthText');
            const mapLiveSectorEl = document.getElementById('azMapLiveSectorText');
            const mapLiveMetaEl = document.getElementById('azMapLiveMetaBadge');
            const mapLiveCardEl = document.getElementById('azMapBottomQthCard');
            if (mapLiveQthEl) {
                const hasStreet = typeof azimuteLastStreet === 'string' && azimuteLastStreet.trim() && !/Sincronizando|Aguardando/i.test(azimuteLastStreet);
                const subCity = [azimuteCurrentSuburb, azimuteCurrentCity].filter(Boolean).join(' • ');
                if (hasStreet) {
                    mapLiveQthEl.textContent = formatFullStatusBarQth(azimuteLastStreet, subCity);
                } else if (subCity) {
                    mapLiveQthEl.textContent = subCity;
                } else if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))) {
                    mapLiveQthEl.textContent = Number(lat).toFixed(5) + ', ' + Number(lon).toFixed(5);
                }
            }
            if (mapLiveSectorEl) {
                mapLiveSectorEl.textContent = closestArea.unidade || closestArea.rede || 'Setor sincronizado';
            }
            if (mapLiveMetaEl) {
                const accNum = Number(acc);
                mapLiveMetaEl.textContent = (Number.isFinite(accNum) && accNum > 0) ? ('±' + Math.round(accNum) + ' m') : '-- m';
            }
            if (mapLiveCardEl && mapLiveCardEl.dataset.azQthClickWired !== '1') {
                mapLiveCardEl.dataset.azQthClickWired = '1';
                mapLiveCardEl.style.cursor = 'pointer';
                mapLiveCardEl.title = 'Toque para atualizar GPS/QTH e centralizar o mapa';
                mapLiveCardEl.addEventListener('click', function (ev) {
                    if (ev && ev.target && ev.target.closest && ev.target.closest('#azMapBottomRouteBtn')) return;
                    const tacObj = (window.AzTac && window.AzTac.tac) || window.azTacState || {};
                    const curLat = Number((tacObj.myPos && tacObj.myPos.lat) || azimuteLastGeoLat || lat);
                    const curLon = Number((tacObj.myPos && tacObj.myPos.lng) || azimuteLastGeoLon || lon);
                    if (Array.isArray(tacObj.maps) && tacObj.maps.length && Number.isFinite(curLat) && Number.isFinite(curLon)) {
                        const m = tacObj.maps.find(x => x && typeof x.flyTo === 'function') || tacObj.maps[0];
                        if (m) m.flyTo({ center: [curLon, curLat], zoom: 17, essential: true });
                    }
                    if (typeof showToast === 'function') showToast('Atualizando GPS e QTH...', 1600);
                    if (typeof navigator !== 'undefined' && navigator.geolocation && typeof navigator.geolocation.getCurrentPosition === 'function') {
                        navigator.geolocation.getCurrentPosition(function (pos) {
                            if (!pos || !pos.coords) return;
                            const nLat = pos.coords.latitude;
                            const nLon = pos.coords.longitude;
                            const nAcc = pos.coords.accuracy || 0;
                            azimuteLastGeoLat = nLat;
                            azimuteLastGeoLon = nLon;
                            azimuteLastGeoAcc = nAcc;
                            updateOfflineProximityData(nLat, nLon, nAcc);
                            if (typeof resolveLocationName === 'function') {
                                try { resolveLocationName(nLat, nLon, true); } catch (_) {}
                            }
                            if (Array.isArray(tacObj.maps) && tacObj.maps.length) {
                                const m = tacObj.maps.find(x => x && typeof x.flyTo === 'function') || tacObj.maps[0];
                                if (m) m.flyTo({ center: [nLon, nLat], zoom: 17, essential: true });
                            }
                        }, function () {}, { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 });
                    }
                });
            }

            const homeRadio = document.getElementById('homeQuickRadio');
            const homeArea = document.getElementById('homeQuickArea');
            const homeHospName = document.getElementById('homeQuickHospName');
            const homeHospDist = document.getElementById('homeHospDistBadge');
            const homeHospEta = document.getElementById('homeQuickHospEta');
            const homeHospBtn = document.getElementById('homeBtnHospRoute');

            azimuteCurrentClosestArea = closestArea;
            if (homeRadio) homeRadio.textContent = closestArea.rede;
            if (homeArea) homeArea.textContent = closestArea.unidade;
            if (homeHospName) homeHospName.textContent = closestHosp.nome;
            if (homeHospDist) homeHospDist.textContent = 'Distância: ~' + driveEst.roadKm + 'km';
            if (homeHospEta) homeHospEta.textContent = 'Tempo est.: ~' + driveEst.mins + 'min • ' + hospClock;
            if (homeHospBtn) homeHospBtn.href = hospUrl;

            // Atualiza Barra de Status no Topo (ROTA HOSP dinamica e REDE resumida)
            const sbHospBtn = document.getElementById('statusBarBtnHosp');
            const sbRedeTxt = document.getElementById('statusBarRedeText');
            if (sbHospBtn) {
                sbHospBtn.href = hospUrl;
                sbHospBtn.title = 'Rota rápida: ' + closestHosp.nome + ' (' + hospClock + ')';
            }
            if (sbRedeTxt) sbRedeTxt.textContent = formatShortRedeName(closestArea.rede);

            // Atualiza Painel de 3 Colunas do Modo GRID
            const gRede = document.getElementById('gridTelemetryRede');
            const gArea = document.getElementById('gridTelemetryArea');
            const gAcc = document.getElementById('gridTelemetryAcc');
            const gHospBtn = document.getElementById('gridBtnHospRoute');
            const gMapBtn = document.getElementById('gridBtnExactMap');
            const gCoords = document.getElementById('gridCenterCoords');
            if (gRede) gRede.textContent = formatShortRedeName(closestArea.rede);
            if (gArea) gArea.textContent = closestArea.unidade;
            if (gAcc && acc) gAcc.textContent = '±' + Math.round(acc) + 'm';
            if (gHospBtn) gHospBtn.href = hospUrl;
            if (gMapBtn) gMapBtn.href = 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lon;
            if (gCoords) gCoords.textContent = lat.toFixed(5) + ', ' + lon.toFixed(5);

            // Atualiza também a aba Saúde / APH (Painel de Monitoramento Hospitalar Inteligente)
            updateSaudeSmartHospitalComparison(lat, lon, closestArea);
            window.azRefreshSaudeHospitals = function () {
                if (azimuteLastGeoLat !== null && azimuteLastGeoLon !== null && azimuteCurrentClosestArea) {
                    updateSaudeSmartHospitalComparison(azimuteLastGeoLat, azimuteLastGeoLon, azimuteCurrentClosestArea);
                }
            };

            // 4. Lógica de Proximidade (BSC vs. Unidade Policial) com Regra de Horário (14:00 às 23:00):
            // - Das 14:00 às 23:00: considera Unidades Policiais e BSCs; se o mais próximo for uma BSC, exibe como "Base / BSC".
            // - Das 23:01 às 13:59: IGNORA todas as BSCs e busca/exibe obrigatoriamente a Unidade Policial mais próxima (Batalhão ou Companhia).
            const bscOpenNow = isAzimuteBscActiveNow(new Date());
            const eligibleSupportList = AZIMUTE_UNIDADES_POLICIAIS.filter(item => {
                if (item.tipo === 'bsc') return bscOpenNow;
                return true;
            });

            const rankedSupport = eligibleSupportList.map(u => {
                const d = azimuteCalcDistKm(lat, lon, u.lat, u.lon);
                return { ...u, linearKm: d, drive: calcEstimatedDriveMinutes(d) };
            }).sort((a, b) => a.linearKm - b.linearKm);

            // Também calcula a Unidade Policial (Batalhão/Cia) mais próxima caso o 1º colocado entre 14h-23h seja uma BSC
            const rankedOnlyUnits = AZIMUTE_UNIDADES_POLICIAIS
                .filter(u => u.tipo === 'unidade')
                .map(u => {
                    const d = azimuteCalcDistKm(lat, lon, u.lat, u.lon);
                    return { ...u, linearKm: d, drive: calcEstimatedDriveMinutes(d) };
                })
                .sort((a, b) => a.linearKm - b.linearKm);

            const closestPolice = rankedSupport[0] || rankedOnlyUnits[0];
            const secondClosestItem = (closestPolice && closestPolice.tipo === 'bsc')
                ? rankedOnlyUnits[0]
                : (rankedOnlyUnits[1] || rankedSupport[1] || null);

            const isClosestBsc = closestPolice && closestPolice.tipo === 'bsc';
            const policeDrive = closestPolice.drive;
            const policeUrl = 'https://www.google.com/maps/dir/?api=1&destination=' + closestPolice.lat + ',' + closestPolice.lon + '&travelmode=driving';

            // Atualiza Caixa "Apoio Mais Próximo (GPS)" no Modo App / Home (Sem textos informativos de horário de BSC)
            const hpTypeLbl = document.getElementById('homeClosestPoliceTypeLabel');
            const hpName = document.getElementById('homeClosestPoliceName');
            const hpAddr = document.getElementById('homeClosestPoliceAddr');
            const hpDist = document.getElementById('homeClosestPoliceDist');
            const hpBtn = document.getElementById('homeClosestPoliceRouteBtn');

            if (hpTypeLbl) {
                hpTypeLbl.textContent = isClosestBsc ? 'Base / BSC Mais Próxima' : 'Unidade Policial Mais Próxima';
                hpTypeLbl.className = isClosestBsc
                    ? 'text-[12px] font-extrabold uppercase text-[var(--az-text-secondary)]'
                    : 'text-[12px] font-bold uppercase text-pmmg-khaki';
            }
            if (hpName) hpName.textContent = closestPolice.nome;
            if (hpAddr) hpAddr.textContent = closestPolice.endereco;
            if (hpDist) hpDist.textContent = '~' + policeDrive.roadKm + 'km • ~' + policeDrive.mins + 'min';
            if (hpBtn) hpBtn.href = policeUrl;

            // Atualiza Hospital Mais Próximo REAL (fisicamente mais próximo via GPS contínuo) no card da Tela Inicial
            const physicalClosestHosp = hospEval.closest || closestHosp;
            const physicalDriveEst = { roadKm: physicalClosestHosp.roadKmStr, mins: physicalClosestHosp.mins };
            const physicalHospUrl = physicalClosestHosp.routeUrl;
            const hhName = document.getElementById('homeClosestHospitalCardName');
            const hhAddr = document.getElementById('homeClosestHospitalCardAddr');
            const hhDist = document.getElementById('homeClosestHospitalCardDist');
            const hhBtn = document.getElementById('homeClosestHospitalCardRouteBtn');
            const hhClock = physicalClosestHosp.clockEta || azFormatDepArrClock(physicalDriveEst.mins);
            if (hhName) hhName.textContent = physicalClosestHosp.nome;
            if (hhAddr) hhAddr.textContent = (physicalClosestHosp.endereco || 'Unidade Hospitalar Mais Próxima') + ' • ' + hhClock;
            if (hhDist) hhDist.textContent = '~' + physicalDriveEst.roadKm + 'km • ~' + physicalDriveEst.mins + 'min';
            if (hhBtn) {
                hhBtn.href = physicalHospUrl;
                hhBtn.onclick = function (ev) {
                    if (ev && ev.preventDefault) ev.preventDefault();
                    if (window.AzNexos && window.AzNexos.native && typeof window.AzNexos.native.openExternalNavigation === 'function') {
                        window.AzNexos.native.openExternalNavigation(physicalClosestHosp.lat, physicalClosestHosp.lon, physicalClosestHosp.nome);
                        return false;
                    }
                    return true;
                };
            }

            // Atualiza Pontos Personalizados Salvos pelo Militar com distância GPS em tempo real
            if (typeof renderHomeNearestSupportCustomPlaces === 'function') {
                renderHomeNearestSupportCustomPlaces(lat, lon);
            }

            // Atualiza RASTREAMENTO contínuo de comércios/serviços conforme deslocamento do GPS
            if (typeof updateAzimuteGpsRastreamento === 'function') {
                updateAzimuteGpsRastreamento(lat, lon, false);
            }

            // Atualiza Card de Destaque Máximo "Unidades Próximas" no Modo GRID
            const gClosestUnit = document.getElementById('gridCenterClosestUnit');
            const gClosestAddr = document.getElementById('gridCenterClosestUnitAddr');
            const gTypeBadge = document.getElementById('gridClosestUnitTypeBadge');
            const gDistBadge = document.getElementById('gridClosestUnitDistBadge');
            const gRouteBtn = document.getElementById('gridClosestUnitRouteBtn');
            const gSecondHint = document.getElementById('gridSecondClosestUnitHint');
            const gBscStatus = document.getElementById('gridBscScheduleStatusBadge');

            if (gClosestUnit) gClosestUnit.textContent = closestPolice.nome;
            if (gClosestAddr) gClosestAddr.textContent = closestPolice.endereco;
            if (gTypeBadge) {
                gTypeBadge.textContent = isClosestBsc ? 'BASE / BSC (14H ÀS 23H)' : 'UNIDADE POLICIAL';
                gTypeBadge.className = 'px-2 py-0.5 rounded bg-[var(--az-surface)] text-pmmg-khaki border border-[#C5A869]/60 font-mono font-extrabold text-[12px] uppercase';
            }
            if (gDistBadge) gDistBadge.textContent = '~' + policeDrive.roadKm + 'km • ~' + policeDrive.mins + 'min';
            if (gRouteBtn) gRouteBtn.href = policeUrl;
            if (gSecondHint && secondClosestItem) {
                const secLabel = isClosestBsc ? 'Unidade Policial Próx.: ' : '2ª Unidade Policial: ';
                gSecondHint.textContent = secLabel + secondClosestItem.nome + ' (~' + secondClosestItem.drive.roadKm + 'km)';
            }
            if (gBscStatus) {
                gBscStatus.textContent = bscOpenNow ? 'BSC Ativa (14:00-23:00)' : 'BSC Ignorada (23:01-13:59)';
                gBscStatus.className = 'font-mono text-[12px] text-pmmg-khaki font-bold shrink-0';
            }

            // b) Ponto de Abastecimento mais próximo
            let closestFuel = AZIMUTE_PONTOS_ABASTECIMENTO[0];
            let minFuelDist = 99999;
            AZIMUTE_PONTOS_ABASTECIMENTO.forEach(f => {
                const d = azimuteCalcDistKm(lat, lon, f.lat, f.lon);
                if (d < minFuelDist) { minFuelDist = d; closestFuel = f; }
            });
            const fuelDrive = calcEstimatedDriveMinutes(minFuelDist);
            const fuelUrl = 'https://www.google.com/maps/dir/?api=1&destination=' + closestFuel.lat + ',' + closestFuel.lon + '&travelmode=driving';
            const hfName = document.getElementById('homeClosestFuelName');
            const hfAddr = document.getElementById('homeClosestFuelAddr');
            const hfDist = document.getElementById('homeClosestFuelDist');
            const hfBtn = document.getElementById('homeClosestFuelRouteBtn');
            if (hfName) hfName.textContent = closestFuel.nome;
            if (hfAddr) hfAddr.textContent = closestFuel.endereco;
            if (hfDist) hfDist.textContent = '~' + fuelDrive.roadKm + 'km';
            if (hfBtn) hfBtn.href = fuelUrl;

            // b2) Posto PRIME (Rede Credenciada SEPLAG-MG) mais próximo por cidade + bairro
            if (typeof window.azUpdateHomePrimeFuelCard === 'function') {
                window.azUpdateHomePrimeFuelCard(azimuteCurrentCity, azimuteCurrentSuburb);
            }

            const gSuppHospName = document.getElementById('gridSupportHospName');
            const gSuppFuelName = document.getElementById('gridSupportFuelName');
            const gSuppFuelDist = document.getElementById('gridSupportFuelDist');
            const gSuppFuelRoute = document.getElementById('gridSupportFuelRouteBtn');
            if (gSuppHospName) gSuppHospName.textContent = closestHosp.nome + ' (~' + driveEst.roadKm + 'km)';
            if (gSuppFuelName) gSuppFuelName.textContent = closestFuel.nome;
            if (gSuppFuelDist) gSuppFuelDist.textContent = '~' + fuelDrive.roadKm + 'km • ~' + fuelDrive.mins + 'min';
            if (gSuppFuelRoute) gSuppFuelRoute.href = fuelUrl;

            // 3. Atualiza Tela Socorro (Modo Prioridade) com Distância e Tempo Médio de Deslocamento
            const sosRadio = document.getElementById('sosBigRadio');
            const sosCoords = document.getElementById('sosBigCoords');
            const sosHosp = document.getElementById('sosBigHospital');
            const sosDist = document.getElementById('sosBigDistance');
            const sosEta = document.getElementById('sosBigEta');
            const sosRoute = document.getElementById('sosBtnHospitalRoute');

            if (sosRadio) sosRadio.textContent = closestArea.rede;
            if (sosCoords) sosCoords.textContent = closestArea.unidade + ' • GPS: ' + lat.toFixed(6) + ', ' + lon.toFixed(6) + ' (±' + acc + 'm)';
            if (sosHosp) sosHosp.textContent = closestHosp.nome;
            if (sosDist) sosDist.textContent = '~' + driveEst.roadKm + 'km (' + minHospDist.toFixed(1) + 'km linear)';
            if (sosEta) sosEta.textContent = '~' + driveEst.mins + 'min • ' + (closestHosp.clockEta || azFormatDepArrClock(driveEst.mins));
            if (sosRoute) {
                sosRoute.href = hospUrl;
                sosRoute.onclick = function (ev) { return window.azHandleRedCrossClick ? window.azHandleRedCrossClick(ev, 'sos') : true; };
            }
        }

        window.azRefreshProximityFromLastFix = function () {
            if (azimuteLastGeoLat !== null && azimuteLastGeoLon !== null) {
                updateOfflineProximityData(azimuteLastGeoLat, azimuteLastGeoLon, azimuteLastGeoAcc || 15);
            }
        };

        // Inicia o watchPosition contínuo via AzRuntime.gps (serviço único central)
        let _azTuGpsUnsub = null;
        let _azTuErrUnsub = null;
        function startAzimuteLiveGps() {
            loadLastValidQthFromCache();
            if (window.AzRuntime && window.AzRuntime.gps) {
                if (!_azTuGpsUnsub) {
                    _azTuGpsUnsub = window.AzRuntime.gps.subscribe(function(fix) {
                        onAzimuteGpsSuccess({ coords: fix });
                    });
                }
                if (!_azTuErrUnsub) {
                    _azTuErrUnsub = window.AzRuntime.events.on('gps:error', onAzimuteGpsError);
                }
                window.AzRuntime.gps.start(false);
                window.AzRuntime.gps.requestImmediateFix();
                return;
            }
            if (!navigator.geolocation) {
                setGpsOnlineState(false, 'GPS Indisponível');
                return;
            }
            if (azimuteWatchId !== null) {
                navigator.geolocation.clearWatch(azimuteWatchId);
            }
            azimuteWatchId = navigator.geolocation.watchPosition(onAzimuteGpsSuccess, onAzimuteGpsError, {
                enableHighAccuracy: true,
                maximumAge: 0,
                timeout: 15000
            });
        }

        let _azQthLookupSeq = 0;
        let _azLastNetLookupTime = 0;
        let _azAnchoredQth = {
            road: '',
            number: '',
            numberKind: 'none',
            baseVerifiedNoNumber: false,
            corner: null,
            suburb: '',
            city: '',
            postcode: '',
            source: '',
            lat: null,
            lon: null,
            ts: 0
        };

        function extractCoreRoadName(txt) {
            if (window.AzContracts && typeof window.AzContracts.normalizeRoadNameCore === 'function') {
                return window.AzContracts.normalizeRoadNameCore(txt);
            }
            return String(txt || '').split(',')[0].split('•')[0].replace(/\(esq\..*$/i, '').trim().toLowerCase();
        }

        function isSameAnchoredRoad(roadA, roadB) {
            if (window.AzContracts && typeof window.AzContracts.isSameNormalizedRoad === 'function') {
                return window.AzContracts.isSameNormalizedRoad(roadA, roadB);
            }
            const a = extractCoreRoadName(roadA);
            const b = extractCoreRoadName(roadB);
            return Boolean(a && b && a === b);
        }

        function applyScopedDictToRoad(roadStr, suburbStr, cityStr, lat, lon, extraNum) {
            if (!roadStr || !window.AzContracts || typeof window.AzContracts.applyScopedStreetDictionary !== 'function') {
                return roadStr;
            }
            const res = window.AzContracts.applyScopedStreetDictionary({
                roadName: roadStr,
                title: roadStr,
                subtitle: [suburbStr, cityStr].filter(Boolean).join(' '),
                lat: lat,
                lng: lon,
                houseNumber: extraNum || ''
            });
            return (res && res.roadName) ? res.roadName : roadStr;
        }

        function sanitizeStrictNum(raw) {
            if (window.AzContracts && typeof window.AzContracts.sanitizeHouseNumber === 'function') {
                return window.AzContracts.sanitizeHouseNumber(raw, { allowSn: false });
            }
            const c = azCleanQthSegment(raw);
            return (/^(?:s\/?n|undefined|null|nan)$/i.test(c)) ? '' : c;
        }

        async function fetchOverpassHouseFallback(lat, lon, radiusM) {
            const mirrors = [
                'https://overpass-api.de/api/interpreter',
                'https://overpass.kumi.systems/api/interpreter'
            ];
            const rNum = Math.min(240, Math.max(95, Math.round(Number(radiusM) || 110)));
            const ovQuery = '[out:json][timeout:4];(way(around:35,' + lat + ',' + lon + ')["highway"]["name"];nwr(around:' + rNum + ',' + lat + ',' + lon + ')["addr:housenumber"];);out center tags 48;';
            let respondedOk = false;
            for (const base of mirrors) {
                try {
                    const ovCtrl = new AbortController();
                    const ovTimer = setTimeout(() => ovCtrl.abort(), 2800);
                    const ovRes = await fetch(base + '?data=' + encodeURIComponent(ovQuery), { signal: ovCtrl.signal });
                    clearTimeout(ovTimer);
                    if (ovRes && ovRes.ok) {
                        respondedOk = true;
                        const ovData = await ovRes.json();
                        if (ovData && Array.isArray(ovData.elements)) {
                            return { elements: ovData.elements, respondedOk: true };
                        }
                    }
                } catch (_) {}
            }
            return { elements: null, respondedOk: respondedOk };
        }

        async function fetchPhotonReverseFallback(lat, lon, roadName) {
            try {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 2600);
                const url = 'https://photon.komoot.io/reverse?lat=' + Number(lat).toFixed(6) + '&lon=' + Number(lon).toFixed(6) + '&limit=15&radius=0.25';
                const res = await fetch(url, { signal: ctrl.signal });
                clearTimeout(timer);
                if (!res || !res.ok) return { hit: null, respondedOk: false };
                const data = await res.json();
                const feats = data && Array.isArray(data.features) ? data.features : [];
                const hit = (window.AzContracts && typeof window.AzContracts.pickHouseNumberFromPhoton === 'function')
                    ? window.AzContracts.pickHouseNumberFromPhoton(feats, lat, lon, roadName)
                    : null;
                return { hit: hit, respondedOk: true };
            } catch (_) {
                return { hit: null, respondedOk: false };
            }
        }

        async function fetchPhotonRoadAddressFallback(lat, lon, roadName, cityName) {
            const cleanRoad = String(roadName || '').trim();
            if (!cleanRoad || /^via\s*(?:local|\/\s*logradouro local)$/i.test(cleanRoad)) {
                return { hit: null, respondedOk: false };
            }
            try {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 2600);
                const q = cityName && !/rmbh/i.test(cityName) ? (cleanRoad + ', ' + cityName) : cleanRoad;
                const url = 'https://photon.komoot.io/api/?q=' + encodeURIComponent(q) + '&lat=' + Number(lat).toFixed(5) + '&lon=' + Number(lon).toFixed(5) + '&limit=10';
                const res = await fetch(url, { signal: ctrl.signal });
                clearTimeout(timer);
                if (!res || !res.ok) return { hit: null, respondedOk: false };
                const data = await res.json();
                const feats = data && Array.isArray(data.features) ? data.features : [];
                const sameRoadFeats = feats.filter((f) => {
                    const p = f && f.properties;
                    const st = p && (p.street || p.name);
                    return Boolean(p && p.housenumber && st && isSameAnchoredRoad(st, cleanRoad));
                });
                const hit = (window.AzContracts && typeof window.AzContracts.pickHouseNumberFromPhoton === 'function')
                    ? window.AzContracts.pickHouseNumberFromPhoton(sameRoadFeats, lat, lon, cleanRoad)
                    : null;
                return { hit: hit, respondedOk: true };
            } catch (_) {
                return { hit: null, respondedOk: false };
            }
        }

        function azFindNearestLocalBairro(lat, lon) {
            let bestUnit = null;
            let bestDist = Infinity;
            if (typeof AZIMUTE_UNIDADES_GEO !== 'undefined' && Array.isArray(AZIMUTE_UNIDADES_GEO)) {
                for (let i = 0; i < AZIMUTE_UNIDADES_GEO.length; i++) {
                    const u = AZIMUTE_UNIDADES_GEO[i];
                    if (!u || !Number.isFinite(Number(u.lat)) || !Number.isFinite(Number(u.lon))) continue;
                    const d = azimuteCalcDistKm(lat, lon, Number(u.lat), Number(u.lon));
                    if (d < bestDist) {
                        bestDist = d;
                        bestUnit = u;
                    }
                }
            }
            const bairro = (bestUnit && bestUnit.bairro) ? String(bestUnit.bairro).trim() : (azimuteCurrentSuburb || '');
            const cidade = (bestUnit && bestUnit.cidade) ? String(bestUnit.cidade).trim() : (azimuteCurrentCity || 'Belo Horizonte');
            return { bairro, cidade, unitName: bestUnit ? bestUnit.nome : '', distKm: bestDist };
        }

        async function applyLocalOfflineQthFallback(lat, lon, acc, mySeq, vecMatch) {
            try {
                const plug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
                if (plug && typeof plug.lookupOfflineQthCell === 'function') {
                    const natRes = await plug.lookupOfflineQthCell({ lat: lat, lng: lon, limit: 3 }).catch(() => null);
                    if (natRes && natRes.available && Array.isArray(natRes.items) && natRes.items.length && mySeq === _azQthLookupSeq) {
                        const hit = natRes.items[0];
                        const natRoad = applyScopedDictToRoad(hit.street, hit.suburb, hit.city, lat, lon, '');
                        applyResolvedQthUi({
                            road: natRoad, resolvedNumber: '', numberKind: 'none',
                            cornerRoad: hit.corner || null, suburb: hit.suburb || '', city: hit.city || 'Belo Horizonte', postcode: '',
                            qthSource: 'sqlite-offline-index', lat: lat, lon: lon, acc: acc
                        });
                        setGpsOnlineState(false, 'GPS Offline (Indice Local)', acc);
                        return;
                    }
                }
            } catch (_) {}
            const offQth = (window.AzIdb && typeof window.AzIdb.lookupOfflineQth === 'function')
                ? await window.AzIdb.lookupOfflineQth(lat, lon).catch(() => null)
                : null;
            if (offQth && mySeq === _azQthLookupSeq) {
                const offRoad = applyScopedDictToRoad(offQth.street, offQth.suburb, offQth.city, lat, lon, offQth.number);
                const offNum = sanitizeStrictNum(offQth.number);
                applyResolvedQthUi({
                    road: offRoad, resolvedNumber: offNum, numberKind: offNum ? (offQth.numberKind || 'estimated') : 'none',
                    cornerRoad: offQth.corner, suburb: offQth.suburb, city: offQth.city, postcode: '',
                    qthSource: offQth.source, lat: lat, lon: lon, acc: acc
                });
                setGpsOnlineState(false, 'GPS Offline (Índice Local)', acc);
                return;
            }
            const coordShort = lat.toFixed(4) + ', ' + lon.toFixed(4);
            const localGeo = azFindNearestLocalBairro(lat, lon);
            let localRoadRef = '';
            if (typeof window.obterQTHProximo === 'function') {
                const baseHit = window.obterQTHProximo(lat, lon);
                if (baseHit && !/Base QTH carregando|Coordenada isolada/i.test(baseHit)) {
                    localRoadRef = String(baseHit).split('|')[0].replace(/\s*\(~\d+m\)/g, '').trim();
                }
            }
            if (!vecMatch) {
                const bairroLabel = localGeo.bairro || azimuteCurrentSuburb || '';
                const roadLabel = localRoadRef
                    ? (localRoadRef + (bairroLabel ? ' • ' + bairroLabel : ''))
                    : (bairroLabel ? ('QTH offline • ' + bairroLabel + ' • ' + coordShort) : ('QTH offline • ' + coordShort));
                if (!azimuteLastStreet || /Sincronizando/i.test(azimuteLastStreet) || !navigator.onLine) {
                    applyResolvedQthUi({
                        road: roadLabel,
                        resolvedNumber: '',
                        numberKind: 'none',
                        cornerRoad: null,
                        suburb: bairroLabel || 'GPS Ativo',
                        city: localGeo.cidade || azimuteCurrentCity || 'Offline',
                        postcode: '',
                        qthSource: 'gps-offline-base',
                        lat: lat,
                        lon: lon,
                        acc: acc
                    });
                } else if (window.azLatestTrustedQth && window.azLatestTrustedQth.value) {
                    window.azLatestTrustedQth.value.lat = lat;
                    window.azLatestTrustedQth.value.lon = lon;
                    window.azLatestTrustedQth.value.acc = acc;
                }
                setGpsOnlineState(false, 'GPS Offline • ' + (bairroLabel ? (bairroLabel + ' • ') : '') + coordShort, acc);
            } else {
                setGpsOnlineState(false, 'GPS Offline (Base Vetorial)', acc);
            }
        }

        async function onAzimuteGpsSuccess(pos) {
            const lat = pos.coords.latitude;
            const lon = pos.coords.longitude;
            const acc = Math.round(pos.coords.accuracy || 10);
            const alt = pos.coords.altitude !== null && pos.coords.altitude !== undefined ? Math.round(pos.coords.altitude) : null;
            const spd = (typeof pos.coords.speed === 'number' && !Number.isNaN(pos.coords.speed)) ? pos.coords.speed : null;
            const hdg = (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)) ? pos.coords.heading : null;

            azimuteLastGeoLat = lat;
            azimuteLastGeoLon = lon;
            window.azimuteCurrentGps = {
                seq: pos.coords.seq,
                lat: lat,
                lng: lon,
                accuracy: pos.coords.accuracy,
                altitude: pos.coords.altitude,
                speed: spd,
                heading: hdg,
                stationaryLocked: Boolean(pos.coords.stationaryLocked),
                courseMoving: Boolean(pos.coords.courseMoving),
                courseBearingDeg: pos.coords.courseBearingDeg != null ? pos.coords.courseBearingDeg : null,
                courseCardinal: pos.coords.courseCardinal || '',
                courseSpeedKmh: pos.coords.courseSpeedKmh || 0,
                ts: pos.coords.ts || Date.now()
            };
            if (typeof window.azimuteOnMainGpsFix === 'function' && typeof pos.coords.seq !== 'number') {
                try { window.azimuteOnMainGpsFix(pos.coords); } catch (_) {}
            }

            setGpsOnlineState(navigator.onLine, navigator.onLine ? 'GPS' : 'GPS Offline (Satélite Ativo)', acc);
            const accEl = document.getElementById('hudGpsAccuracy');
            if (accEl) accEl.textContent = 'Precisão: ±' + acc + 'm';

            const coordsEl = document.getElementById('detailExactCoords');
            if (coordsEl) coordsEl.textContent = lat.toFixed(6) + ', ' + lon.toFixed(6);

            const mapsBtn = document.getElementById('btnOpenCurrentInMaps');
            if (mapsBtn) mapsBtn.href = 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lon;
            const homePillLoc = document.getElementById('btnHomePillExactLoc');
            if (homePillLoc) homePillLoc.href = 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lon;

            if (alt !== null) {
                const altEl = document.getElementById('detAltitude');
                const altQuick = document.getElementById('hudAltitudeQuickBadge');
                if (altEl) altEl.textContent = alt + 'm';
                if (altQuick) altQuick.textContent = 'Altitude: ' + alt + 'm';
                try { localStorage.setItem('azimute_last_altitude', alt + 'm'); } catch (e) {}
            }

            updateOfflineProximityData(lat, lon, acc);
            if (typeof window.azRefreshMovementReferenceUi === 'function') window.azRefreshMovementReferenceUi();
            if (typeof window.azScheduleAutoSectorPrecache === 'function') window.azScheduleAutoSectorPrecache();

            // Leitura instantânea local via malha vetorial MapLibre (0ms) + geocodificação progressiva em 2 fases
            const now = Date.now();
            const vecMatch = (typeof window.azResolveInstantLocalStreet === 'function')
                ? window.azResolveInstantLocalStreet(lat, lon, hdg)
                : null;
            const vecStreetResolved = vecMatch && vecMatch.street
                ? applyScopedDictToRoad(vecMatch.street, azimuteCurrentSuburb || '', azimuteCurrentCity || '', lat, lon, vecMatch.houseNumber)
                : '';
            const hasActiveSync = Boolean(azimuteLastStreet && !/Sincronizando/i.test(azimuteLastStreet));
            const anchorDistM = (_azAnchoredQth.lat !== null && _azAnchoredQth.lon !== null)
                ? azimuteCalcDistKm(lat, lon, _azAnchoredQth.lat, _azAnchoredQth.lon) * 1000
                : 999;
            const vecSameAsCurrent = Boolean(vecStreetResolved && hasActiveSync && isSameAnchoredRoad(vecStreetResolved, azimuteLastStreet));
            const coarsePcAnchorLock = acc > 35 && hasActiveSync && Boolean(_azAnchoredQth.number) && anchorDistM <= Math.max(85, acc * 0.75);
            const vecSwitchedStreet = Boolean(vecStreetResolved && vecMatch.distM <= 24 && !vecSameAsCurrent && !coarsePcAnchorLock);

            if (vecSwitchedStreet || (vecStreetResolved && !hasActiveSync)) {
                let instantNum = sanitizeStrictNum(vecMatch.houseNumber);
                let instantKind = instantNum ? (vecMatch.numberKind || 'estimated') : 'none';
                let instantSrc = instantNum && vecMatch.numberSource ? vecMatch.numberSource : 'maplibre-vector';
                if (!instantNum && _azAnchoredQth.number && isSameAnchoredRoad(vecStreetResolved, _azAnchoredQth.road) && anchorDistM <= Math.max(95, acc * 1.1)) {
                    instantNum = _azAnchoredQth.number;
                    instantKind = _azAnchoredQth.numberKind;
                    instantSrc = _azAnchoredQth.source || instantSrc;
                }
                applyResolvedQthUi({
                    road: vecStreetResolved,
                    resolvedNumber: instantNum,
                    numberKind: instantKind,
                    cornerRoad: vecMatch.cornerRoad || null,
                    suburb: azimuteCurrentSuburb || '',
                    city: azimuteCurrentCity || '',
                    postcode: '',
                    qthSource: instantSrc,
                    lat: lat,
                    lon: lon,
                    acc: acc
                });
                if (!instantNum && window.AzIdb && typeof window.AzIdb.lookupOfflineQth === 'function') {
                    window.AzIdb.lookupOfflineQth(lat, lon, { preferredRoad: vecStreetResolved, maxDistM: 180 }).then(function (idbHit) {
                        const hitNum = idbHit ? sanitizeStrictNum(idbHit.number) : '';
                        if (!hitNum) return;
                        if (azimuteLastStreet && idbHit.street && !isSameAnchoredRoad(idbHit.street, azimuteLastStreet) && (idbHit.distanceM || 999) > 45) return;
                        applyResolvedQthUi({
                            road: vecStreetResolved || idbHit.street,
                            resolvedNumber: hitNum,
                            numberKind: idbHit.numberKind || 'estimated',
                            cornerRoad: vecMatch.cornerRoad || idbHit.corner || null,
                            suburb: azimuteCurrentSuburb || idbHit.suburb || '',
                            city: azimuteCurrentCity || idbHit.city || '',
                            postcode: '',
                            qthSource: idbHit.source || 'idb-numeral-interpolated',
                            lat: lat,
                            lon: lon,
                            acc: acc
                        });
                    }).catch(function () {});
                }
            }

            const prevLookupLat = window._azLastLookupLat ?? null;
            const prevLookupLon = window._azLastLookupLon ?? null;
            let movedMeters = 999;
            if (prevLookupLat !== null && prevLookupLon !== null) {
                movedMeters = azimuteCalcDistKm(lat, lon, prevLookupLat, prevLookupLon) * 1000;
            }

            const timeSinceNet = now - _azLastNetLookupTime;
            const hasAnchoredRealNum = Boolean(_azAnchoredQth.road && _azAnchoredQth.number && _azAnchoredQth.number !== 'S/N');
            const minMovedGate = hasAnchoredRealNum ? Math.max(18, Math.min(55, acc > 35 ? acc * 0.45 : 18)) : (acc > 35 ? Math.max(14, Math.min(40, acc * 0.35)) : 8);
            const staleLookupMs = (hasAnchoredRealNum && movedMeters < 15) ? 120000 : ((hasActiveSync && movedMeters < 10) ? 25000 : 5500);
            const shouldLookup = vecSwitchedStreet || movedMeters >= minMovedGate || (now - azimuteLastLookupTime) > staleLookupMs;
            if (shouldLookup && (timeSinceNet >= 1600 || movedMeters >= Math.max(20, minMovedGate) || vecSwitchedStreet)) {
                window._azLastLookupLat = lat;
                window._azLastLookupLon = lon;
                azimuteLastLookupTime = now;
                _azLastNetLookupTime = now;
                const mySeq = ++_azQthLookupSeq;

                if (navigator.onLine !== false) {
                    try {
                        const nomCtrl = typeof AbortController === 'function' ? new AbortController() : null;
                        const nomTimer = nomCtrl ? setTimeout(() => nomCtrl.abort(), 2000) : null;
                        const res = await fetch(
                            'https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' + lat + '&lon=' + lon + '&zoom=18&addressdetails=1&extratags=1&namedetails=1&accept-language=pt-BR',
                            nomCtrl ? { signal: nomCtrl.signal } : undefined
                        );
                        if (nomTimer) clearTimeout(nomTimer);
                        const movedNowM = azimuteLastGeoLat !== null ? azimuteCalcDistKm(lat, lon, azimuteLastGeoLat, azimuteLastGeoLon) * 1000 : 0;
                        if (mySeq !== _azQthLookupSeq && movedNowM > Math.max(70, acc * 0.8)) return;
                        if (movedNowM > Math.max(120, acc * 1.15)) return;

                        const data = await res.json();
                        const movedPostJsonM = azimuteLastGeoLat !== null ? azimuteCalcDistKm(lat, lon, azimuteLastGeoLat, azimuteLastGeoLon) * 1000 : 0;
                        if (mySeq !== _azQthLookupSeq && movedPostJsonM > Math.max(70, acc * 0.8)) return;
                        if (movedPostJsonM > Math.max(120, acc * 1.15)) return;
                        if (data && data.address) {
                            const nomRoadRaw = data.address.road || data.address.pedestrian || data.address.footway || data.address.path || data.address.cycleway || data.name || 'Via / Logradouro local';
                            let road = nomRoadRaw;
                            // Desempate vetorial anti-arterial: apenas quando precisao GPS fina (<= 30m)
                            const vecLatest = (typeof window.azResolveInstantLocalStreet === 'function')
                                ? window.azResolveInstantLocalStreet(lat, lon, hdg)
                                : vecMatch;
                            if (acc <= 30 && vecLatest && vecLatest.street && vecLatest.aligned && vecLatest.distM <= 15) {
                                const nomCand = Array.isArray(vecLatest.candidates)
                                    ? vecLatest.candidates.find(c => isSameAnchoredRoad(c.name, road))
                                    : null;
                                if (!isSameAnchoredRoad(road, vecLatest.street) && (!nomCand || nomCand.distM > vecLatest.distM + 10)) {
                                    road = vecLatest.street;
                                }
                            }

                            const suburb = data.address.suburb || data.address.neighbourhood || data.address.quarter || data.address.city_district || '';
                            const city = data.address.city || data.address.town || data.address.municipality || 'RMBH';
                            const stateCode = data.address['ISO3166-2-lvl4'] ? data.address['ISO3166-2-lvl4'].split('-').pop() : 'MG';
                            road = applyScopedDictToRoad(road, suburb, city, lat, lon, '');
                            const switchedByVec = !isSameAnchoredRoad(nomRoadRaw, road);

                            const rawExplicitNom = data.address.house_number ? String(data.address.house_number).trim() : '';
                            const explicitNomSn = /^s\/?n$/i.test(rawExplicitNom);
                            let resolvedNumber = !switchedByVec
                                ? ((window.AzContracts && typeof window.AzContracts.extractHouseNumberFromReverseData === 'function')
                                    ? window.AzContracts.extractHouseNumberFromReverseData(data, nomRoadRaw)
                                    : sanitizeStrictNum(rawExplicitNom))
                                : '';
                            let numberKind = resolvedNumber ? 'exact' : 'none';
                            let qthSource = resolvedNumber ? 'nominatim-exact' : 'nominatim-road';
                            let cornerRoad = (vecLatest && vecLatest.cornerRoad) ? vecLatest.cornerRoad : null;

                            if (!resolvedNumber && vecLatest && sanitizeStrictNum(vecLatest.houseNumber)) {
                                resolvedNumber = sanitizeStrictNum(vecLatest.houseNumber);
                                numberKind = vecLatest.numberKind || 'estimated';
                                qthSource = vecLatest.numberSource || 'maplibre-housenumber';
                            }
                            if (!resolvedNumber && typeof window.azResolveLocalHouseNumber === 'function') {
                                const tileHn = window.azResolveLocalHouseNumber(lat, lon, road);
                                if (tileHn && sanitizeStrictNum(tileHn.number)) {
                                    resolvedNumber = sanitizeStrictNum(tileHn.number);
                                    numberKind = tileHn.kind || 'estimated';
                                    qthSource = tileHn.source || 'maplibre-housenumber';
                                }
                            }
                            if (!resolvedNumber && window.AzIdb && typeof window.AzIdb.lookupOfflineQth === 'function') {
                                try {
                                    const localNumHit = await window.AzIdb.lookupOfflineQth(lat, lon, {
                                        preferredRoad: road,
                                        maxDistM: Math.min(220, Math.max(120, Math.round(acc * 1.1)))
                                    });
                                    const movedPostIdbM = azimuteLastGeoLat !== null ? azimuteCalcDistKm(lat, lon, azimuteLastGeoLat, azimuteLastGeoLon) * 1000 : 0;
                                    if (mySeq !== _azQthLookupSeq && movedPostIdbM > Math.max(70, acc * 0.8)) return;
                                    if (movedPostIdbM > Math.max(120, acc * 1.15)) return;
                                    const idbNum = localNumHit ? sanitizeStrictNum(localNumHit.number) : '';
                                    if (idbNum) {
                                        if (isSameAnchoredRoad(localNumHit.street, road) || (localNumHit.distanceM || 999) <= 45) {
                                            resolvedNumber = idbNum;
                                            numberKind = localNumHit.numberKind || 'estimated';
                                            qthSource = localNumHit.source || 'idb-numeral-interpolated';
                                        }
                                    }
                                } catch (_) {}
                            }
                            const movedPreP2M = azimuteLastGeoLat !== null ? azimuteCalcDistKm(lat, lon, azimuteLastGeoLat, azimuteLastGeoLon) * 1000 : 0;
                            if (mySeq !== _azQthLookupSeq && movedPreP2M > Math.max(70, acc * 0.8)) return;
                            if (movedPreP2M > Math.max(120, acc * 1.15)) return;
                            if (!resolvedNumber && _azAnchoredQth.number && _azAnchoredQth.number !== 'S/N' && isSameAnchoredRoad(_azAnchoredQth.road, road)) {
                                const dToAnchorM = (_azAnchoredQth.lat !== null && _azAnchoredQth.lon !== null)
                                    ? azimuteCalcDistKm(lat, lon, _azAnchoredQth.lat, _azAnchoredQth.lon) * 1000
                                    : 0;
                                if (dToAnchorM <= Math.max(95, Math.min(220, acc * 1.15))) {
                                    resolvedNumber = _azAnchoredQth.number;
                                    numberKind = _azAnchoredQth.numberKind || 'estimated';
                                    qthSource = _azAnchoredQth.source || 'anchor-preserved';
                                }
                            }

                            // Fase 2 imediata: exibe Logradouro + numero (se ja disponivel) + bairro SEM esperar CEP/Overpass/Photon
                            applyResolvedQthUi({
                                road: road, resolvedNumber: resolvedNumber, numberKind: numberKind,
                                cornerRoad: cornerRoad, suburb: suburb, city: city, postcode: '',
                                qthSource: qthSource, lat: lat, lon: lon, acc: acc
                            });

                            // Fase 3 paralela nao-bloqueante: Overpass (com espelho), Photon reverse/road, CEP e Geocoder nativo Android
                            const ovRadiusM = Math.min(240, Math.max(95, acc ? Math.round(acc * 1.15) : 110));
                            const needPhotonFallback = !resolvedNumber || numberKind !== 'exact';
                            const ovPromise = fetchOverpassHouseFallback(lat, lon, ovRadiusM);
                            const photonRevPromise = needPhotonFallback
                                ? fetchPhotonReverseFallback(lat, lon, road)
                                : Promise.resolve({ hit: null, respondedOk: false });
                            const nativeGeoPromise = (!resolvedNumber && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative && typeof window.Capacitor.Plugins.AzimuteNative.reverseGeocodeNative === 'function')
                                ? window.Capacitor.Plugins.AzimuteNative.reverseGeocodeNative({ lat: lat, lon: lon }).catch(() => null)
                                : Promise.resolve(null);

                            const [cepRes, ovOut, photonRevOut, natGeoRes] = await Promise.all([
                                resolveExactStreetCep(road, suburb, city, stateCode, data).catch(() => ''),
                                ovPromise,
                                photonRevPromise,
                                nativeGeoPromise
                            ]);
                            const distNowFinalM = azimuteLastGeoLat !== null ? azimuteCalcDistKm(lat, lon, azimuteLastGeoLat, azimuteLastGeoLon) * 1000 : 0;
                            const currentRoadStillSame = !azimuteLastStreet || /Sincronizando/i.test(azimuteLastStreet) || isSameAnchoredRoad(azimuteLastStreet, road);
                            if (mySeq !== _azQthLookupSeq && (!currentRoadStillSame || distNowFinalM > Math.max(140, acc * 1.2))) return;
                            if (distNowFinalM > Math.max(180, acc * 1.35)) return;

                            const ovElements = ovOut && Array.isArray(ovOut.elements) ? ovOut.elements : null;
                            let enrichCorner = cornerRoad;
                            let enrichNum = resolvedNumber;
                            let enrichKind = numberKind;
                            let enrichSrc = qthSource;
                            let baseVerifiedNoNumber = false;

                            if (Array.isArray(ovElements)) {
                                for (const el of ovElements) {
                                    if (el.type === 'way' && el.tags && el.tags.highway && el.tags.name) {
                                        const candidate = el.tags.name.trim();
                                        if (candidate && !isSameAnchoredRoad(candidate, road)) {
                                            enrichCorner = applyScopedDictToRoad(candidate, suburb, city, lat, lon, '');
                                            break;
                                        }
                                    }
                                }
                                if ((!enrichNum || enrichKind === 'estimated') && window.AzContracts && typeof window.AzContracts.pickHouseNumberFromOverpass === 'function') {
                                    const picked = window.AzContracts.pickHouseNumberFromOverpass(ovElements, lat, lon, road);
                                    const pickedNum = picked ? sanitizeStrictNum(picked.number) : '';
                                    if (pickedNum && (!enrichNum || picked.kind === 'exact')) {
                                        enrichNum = pickedNum;
                                        enrichKind = picked.kind || 'estimated';
                                        enrichSrc = 'overpass-housenumber';
                                    }
                                }
                            }
                            if ((!enrichNum || enrichKind !== 'exact') && photonRevOut && photonRevOut.hit) {
                                const phNum = sanitizeStrictNum(photonRevOut.hit.number);
                                if (phNum && (!enrichNum || photonRevOut.hit.kind === 'exact')) {
                                    enrichNum = phNum;
                                    enrichKind = photonRevOut.hit.kind || 'estimated';
                                    enrichSrc = photonRevOut.hit.source || 'photon-reverse-housenumber';
                                }
                            }
                            if (!enrichNum && natGeoRes && natGeoRes.ok && natGeoRes.number) {
                                const natNum = sanitizeStrictNum(natGeoRes.number);
                                if (natNum) {
                                    enrichNum = natNum;
                                    enrichKind = natGeoRes.numberKind || 'exact';
                                    enrichSrc = natGeoRes.source || 'android-geocoder';
                                }
                            }

                            let photonRoadRespondedOk = false;
                            if (!enrichNum) {
                                const photonRoadOut = await fetchPhotonRoadAddressFallback(lat, lon, road, city);
                                photonRoadRespondedOk = Boolean(photonRoadOut && photonRoadOut.respondedOk);
                                if (photonRoadOut && photonRoadOut.hit) {
                                    const prNum = sanitizeStrictNum(photonRoadOut.hit.number);
                                    if (prNum) {
                                        enrichNum = prNum;
                                        enrichKind = photonRoadOut.hit.kind || 'estimated';
                                        enrichSrc = 'photon-road-nearest';
                                    }
                                }
                            }

                            if (window.AzIdb && typeof window.AzIdb.recordOverpassAddressElements === 'function') {
                                window.AzIdb.recordOverpassAddressElements(ovElements, road, suburb, city, {
                                    lat: lat, lon: lon, street: road, number: sanitizeStrictNum(enrichNum), suburb: suburb, city: city, corner: enrichCorner || ''
                                }).catch(function () {});
                            }

                            if (!enrichNum) {
                                const baseQueriedClean = Boolean(
                                    explicitNomSn ||
                                    (ovOut && ovOut.respondedOk) ||
                                    (photonRevOut && photonRevOut.respondedOk) ||
                                    photonRoadRespondedOk
                                );
                                if (baseQueriedClean) {
                                    enrichNum = 'S/N';
                                    enrichKind = 'unnumbered';
                                    enrichSrc = 'base-verified-sn';
                                    baseVerifiedNoNumber = true;
                                }
                            }

                            if (cepRes || enrichCorner !== cornerRoad || enrichNum !== resolvedNumber || baseVerifiedNoNumber) {
                                applyResolvedQthUi({
                                    road: road, resolvedNumber: enrichNum, numberKind: enrichKind,
                                    baseVerifiedNoNumber: baseVerifiedNoNumber,
                                    cornerRoad: enrichCorner, suburb: suburb, city: city, postcode: cepRes || '',
                                    qthSource: enrichSrc, lat: lat, lon: lon, acc: acc
                                });
                            }
                        }
                    } catch (err) {
                        if (mySeq !== _azQthLookupSeq) return;
                        await applyLocalOfflineQthFallback(lat, lon, acc, mySeq, vecMatch);
                    }
                } else {
                    await applyLocalOfflineQthFallback(lat, lon, acc, mySeq, vecMatch);
                }
            }

            // Clima agora apenas sob demanda (sem chamadas automáticas no GPS para máxima fluidez do mapa)
        }

        function applyResolvedQthUi(q) {
            const suburb = azCleanQthSegment(q.suburb);
            const city = azCleanQthSegment(q.city);
            const lat = q.lat;
            const lon = q.lon;
            const acc = q.acc;
            const allowSn = Boolean(q.baseVerifiedNoNumber || q.allowSn || q.numberKind === 'unnumbered');
            const rawNum = azCleanQthSegment(q.resolvedNumber);
            const resolvedNumber = (window.AzContracts && typeof window.AzContracts.sanitizeHouseNumber === 'function')
                ? window.AzContracts.sanitizeHouseNumber(rawNum, { allowSn: allowSn })
                : rawNum;
            const effectiveNum = resolvedNumber || (allowSn ? 'S/N' : '');
            const roadRaw = azCleanQthSegment(q.road).replace(/,\s*$/g, '').trim() || 'Via local';
            const road = applyScopedDictToRoad(roadRaw, suburb, city, lat, lon, effectiveNum);
            const numberKind = effectiveNum === 'S/N' ? 'unnumbered' : (effectiveNum ? (q.numberKind || 'exact') : 'none');
            const cornerRoad = azCleanQthSegment(q.cornerRoad) || null;
            const postcode = azCleanQthSegment(q.postcode);
            const qthSource = q.qthSource || 'local';

            if (window.AzContracts && typeof window.AzContracts.formatStreetWithNumber === 'function') {
                azimuteLastStreet = window.AzContracts.formatStreetWithNumber(road, effectiveNum, null, { allowSn: allowSn });
            } else {
                azimuteLastStreet = road + (effectiveNum ? ', ' + effectiveNum : '');
            }
            azimuteCurrentSuburb = suburb;
            azimuteCurrentCity = city;
            _azAnchoredQth = {
                road: road,
                number: effectiveNum,
                numberKind: numberKind,
                baseVerifiedNoNumber: allowSn,
                corner: cornerRoad,
                suburb: suburb,
                city: city,
                postcode: postcode,
                source: qthSource,
                lat: lat != null ? Number(lat) : _azAnchoredQth.lat,
                lon: lon != null ? Number(lon) : _azAnchoredQth.lon,
                ts: Date.now()
            };

            const subText = [suburb, city].filter(Boolean).join(' • ') + postcode;
            const statusDisplayText = formatFullStatusBarQth(azimuteLastStreet, subText);
            const timeStr = new Date().toLocaleString('pt-BR');

            if (window.AzContracts && window.AzRuntime && window.AzRuntime.events) {
                const trustedQth = window.AzContracts.createTrustedDatum({
                    value: {
                        street: road,
                        number: effectiveNum || null,
                        numberKind: numberKind,
                        baseVerifiedNoNumber: allowSn,
                        corner: cornerRoad || null,
                        suburb: suburb,
                        city: city,
                        postcode: String(postcode).trim(),
                        fullAddress: azimuteLastStreet,
                        displayText: statusDisplayText,
                        lat: lat,
                        lon: lon,
                        acc: acc
                    },
                    source: qthSource,
                    confidence: numberKind === 'exact' ? 'exact' : (numberKind === 'estimated' ? 'estimated' : 'fallback'),
                    ttlMs: 120000
                });
                window.azLatestTrustedQth = trustedQth;
                window.AzRuntime.events.emit(window.AzContracts.TOPICS.NEXO_QTH_UPDATED, trustedQth);
            }

            const elStreet = document.getElementById('hudCurrentStreet');
            const elSub = document.getElementById('hudCurrentSuburb');
            if (elStreet) elStreet.textContent = azimuteLastStreet;
            if (elSub) elSub.textContent = subText;
            const hQth = document.getElementById('homeQuickQth');
            const hSub = document.getElementById('homeQuickSuburb');
            const sbQth = document.getElementById('statusBarQth');
            if (hQth) hQth.textContent = azimuteLastStreet;
            if (hSub) hSub.textContent = subText;
            if (sbQth && sbQth.textContent !== statusDisplayText) sbQth.textContent = statusDisplayText;
            const hudStreetLine = document.getElementById('azHudStreetLine');
            if (hudStreetLine && statusDisplayText && statusDisplayText !== '--' && hudStreetLine.textContent !== statusDisplayText) {
                hudStreetLine.textContent = statusDisplayText;
            }
            const cornerLabel = cornerRoad ? ('ESQ. ' + cornerRoad.toUpperCase()) : '';
            ['statusBarCornerLine', 'hudCurrentCornerLine', 'azHudCornerLine'].forEach((cid) => {
                const cel = document.getElementById(cid);
                if (!cel) return;
                if (cel.textContent !== cornerLabel) cel.textContent = cornerLabel;
                if (cid === 'azHudCornerLine') {
                    cel.style.display = cornerLabel ? 'block' : 'none';
                } else if (cid === 'statusBarCornerLine') {
                    cel.classList.remove('hidden');
                    cel.classList.toggle('az-corner-empty', !cornerLabel);
                } else {
                    cel.classList.toggle('hidden', !cornerLabel);
                }
            });
            const gQth = document.getElementById('gridCenterQth');
            const gSub = document.getElementById('gridCenterSuburb');
            if (gQth) gQth.textContent = azimuteLastStreet;
            if (gSub) gSub.textContent = subText;
            const elSaved = document.getElementById('hudLastSavedTimestamp');
            if (elSaved) elSaved.textContent = 'Último QTH registrado: ' + timeStr;
            const elSosSt = document.getElementById('sosBigStreet');
            const elSosSub = document.getElementById('sosBigSuburb');
            if (elSosSt) elSosSt.textContent = azimuteLastStreet;
            if (elSosSub) elSosSub.textContent = subText;

            updateOfflineProximityData(lat, lon, acc);
            if (typeof window.azRefreshMovementReferenceUi === 'function') window.azRefreshMovementReferenceUi();
            if (typeof window.azScheduleAutoSectorPrecache === 'function') window.azScheduleAutoSectorPrecache();

            const rCiaBpmBadge = document.getElementById('hudLocationCiaBpmBadge');
            if (rCiaBpmBadge && typeof formatCiaBatalhaoHeaderLabel === 'function') {
                const _nextB = formatCiaBatalhaoHeaderLabel(azimuteCurrentClosestArea, subText, azimuteLastStreet); if (rCiaBpmBadge.textContent !== _nextB) rCiaBpmBadge.textContent = _nextB;
            }

            saveLastValidQthToCache({
                street: azimuteLastStreet,
                number: resolvedNumber || '',
                baseVerifiedNoNumber: allowSn,
                corner: cornerRoad || '',
                suburb: subText,
                suburbRaw: suburb,
                cityRaw: city,
                cepVerified: Boolean(postcode),
                lat: lat,
                lon: lon,
                acc: acc,
                alt: document.getElementById('detAltitude') ? document.getElementById('detAltitude').textContent : null,
                timestamp: timeStr
            });
        }
        function refreshMovementReferenceUi(courseOverride) {
            if (!window.AzContracts || typeof window.AzContracts.evaluateMovementReference !== 'function') return null;
            const rtGps = window.AzRuntime && window.AzRuntime.gps ? window.AzRuntime.gps : null;
            const cur = window.azimuteCurrentGps || (rtGps && rtGps.getLastFix ? rtGps.getLastFix() : null);
            const rtCourse = (rtGps && typeof rtGps.getCourseState === 'function') ? rtGps.getCourseState() : null;
            const cs = courseOverride || rtCourse || (cur ? {
                moving: Boolean(cur.courseMoving),
                bearingDeg: cur.courseBearingDeg,
                speedKmh: cur.courseSpeedKmh || 0,
                lat: cur.lat,
                lng: cur.lng
            } : {
                moving: false,
                bearingDeg: null,
                speedKmh: 0,
                lat: azimuteLastGeoLat,
                lng: azimuteLastGeoLon
            });
            const validStreet = (typeof azimuteLastStreet === 'string' && azimuteLastStreet && !/Sincronizando/i.test(azimuteLastStreet)) ? azimuteLastStreet : '';
            const ref = window.AzContracts.evaluateMovementReference(cs, {
                street: validStreet,
                suburb: typeof azimuteCurrentSuburb === 'string' ? azimuteCurrentSuburb : '',
                city: typeof azimuteCurrentCity === 'string' ? azimuteCurrentCity : '',
                extraRefs: typeof AZIMUTE_UNIDADES_POLICIAIS !== 'undefined' ? AZIMUTE_UNIDADES_POLICIAIS : null
            });
            window.azLatestMovementRef = ref;

            const showMoving = Boolean(ref && ref.moving && ref.courseSummary);
            const curAccM = Math.round((cur && cur.accuracy) || (typeof azimuteLastGeoAcc === 'number' ? azimuteLastGeoAcc : 0) || 0);
            let wifiMateQthNote = '';
            if (!showMoving && curAccM > 50 && window.AzTac && window.AzTac.tac && window.AzTac.tac.teammates && typeof azimuteLastGeoLat === 'number' && typeof azimuteLastGeoLon === 'number') {
                const peers = Object.values(window.AzTac.tac.teammates);
                for (let pi = 0; pi < peers.length; pi++) {
                    const pm = peers[pi];
                    if (!pm || typeof pm.lat !== 'number' || typeof pm.lng !== 'number') continue;
                    const pAcc = typeof pm.accuracyM === 'number' ? pm.accuracyM : 25;
                    if (pAcc <= 50 && typeof calcDistMeters === 'function') {
                        const dM = calcDistMeters(azimuteLastGeoLat, azimuteLastGeoLon, pm.lat, pm.lng);
                        if (dM <= Math.max(80, curAccM + pAcc + 40)) {
                            wifiMateQthNote = 'Mesmo QTH (Wi-Fi PC)' + (pm.qth ? (' • ' + pm.qth) : '');
                            break;
                        }
                    }
                }
            }
            const stationaryFallback = wifiMateQthNote || (curAccM > 250
                ? 'QTH aproximado (Wi-Fi PC ±' + curAccM + 'm)'
                : '');
            const hudBox = document.getElementById('azMicroTelemetryHud');
            const hudCourseEl = document.getElementById('azHudCourseLine');
            if (hudCourseEl) {
                hudCourseEl.textContent = showMoving ? ref.courseSummary : stationaryFallback;
                hudCourseEl.style.display = (showMoving || stationaryFallback) ? 'block' : 'none';
            }
            if (hudBox) {
                hudBox.classList.toggle('has-course', Boolean(showMoving || stationaryFallback));
            }

            const sbCourseEl = document.getElementById('statusBarCourseLine');
            if (sbCourseEl) {
                sbCourseEl.textContent = showMoving ? ref.courseSummary : stationaryFallback;
                sbCourseEl.classList.toggle('hidden', !showMoving && !stationaryFallback);
            }

            const detCourseEl = document.getElementById('hudCurrentCourseLine');
            if (detCourseEl) {
                const detTxt = showMoving
                    ? ref.courseSummary
                    : (stationaryFallback || (ref && ref.proxBairro ? (((/\b(BPM|Cia|RCAT|Batalh|Pelot|Rotam|Gepar|Gate|BPE|BPChq|Cavalaria|Delegacia|DPM|Companhia|Comando|Base)\b/i.test(ref.proxBairro) ? 'Próximo à unidade: ' : 'Ref.: ')) + ref.proxBairro) : ''));
                detCourseEl.textContent = detTxt;
                detCourseEl.classList.toggle('hidden', !detTxt);
            }

            const sosCourseEl = document.getElementById('sosBigCourse');
            if (sosCourseEl) {
                const sosTxt = showMoving
                    ? ref.courseSummary
                    : (stationaryFallback || (ref && ref.proxBairro ? ('PROX. ' + ref.proxBairro.toUpperCase()) : ''));
                sosCourseEl.textContent = sosTxt;
                sosCourseEl.classList.toggle('hidden', !sosTxt);
            }

            const bigQthCourse = document.getElementById('azBigQthCourseText');
            if (bigQthCourse) {
                const bTxt = showMoving
                    ? ref.courseSummary
                    : (stationaryFallback || (ref && ref.proxBairro ? ('PROX. ' + ref.proxBairro.toUpperCase()) : ''));
                bigQthCourse.textContent = bTxt;
                bigQthCourse.style.display = bTxt ? 'block' : 'none';
            }
            return ref;
        }
        window.azRefreshMovementReferenceUi = refreshMovementReferenceUi;
        window.azApplyResolvedQthUi = applyResolvedQthUi;

        window.azResolveCompleteOfflineQthForScreen = async function (opts) {
            const o = opts || {};
            const rtGps = window.AzRuntime && window.AzRuntime.gps ? window.AzRuntime.gps : null;
            const cur = window.azimuteCurrentGps || (rtGps && rtGps.getLastFix ? rtGps.getLastFix() : null);
            const lat = (cur && Number.isFinite(Number(cur.lat))) ? Number(cur.lat)
                : (typeof azimuteLastGeoLat === 'number' ? azimuteLastGeoLat : -19.9191);
            const lon = (cur && Number.isFinite(Number(cur.lng))) ? Number(cur.lng)
                : (typeof azimuteLastGeoLon === 'number' ? azimuteLastGeoLon : -43.9386);
            const acc = Math.round((cur && cur.accuracy) || azimuteLastGeoAcc || 12);

            if (o.refreshProximity !== false) {
                try { updateOfflineProximityData(lat, lon, acc); } catch (_) {}
            }

            let trusted = window.azLatestTrustedQth && window.azLatestTrustedQth.value ? window.azLatestTrustedQth.value : null;
            let road = (trusted && trusted.street) || '';
            let number = (trusted && trusted.number) || '';
            let corner = (trusted && trusted.corner) || '';
            let suburb = (trusted && trusted.suburb) || (typeof azimuteCurrentSuburb === 'string' ? azimuteCurrentSuburb : '') || '';
            let city = (trusted && trusted.city) || (typeof azimuteCurrentCity === 'string' ? azimuteCurrentCity : '') || '';
            let source = (window.azLatestTrustedQth && window.azLatestTrustedQth.source) || 'local';

            if ((!road || /Sincronizando/i.test(road)) && typeof window.azResolveInstantLocalStreet === 'function') {
                const vec = window.azResolveInstantLocalStreet(lat, lon, cur && cur.heading);
                if (vec && vec.street) {
                    road = applyScopedDictToRoad(vec.street, suburb, city, lat, lon, vec.houseNumber);
                    number = number || sanitizeStrictNum(vec.houseNumber);
                    corner = corner || vec.cornerRoad || '';
                    source = 'vector-tiles';
                }
            }
            if ((!road || !number || !corner) && window.AzIdb && typeof window.AzIdb.lookupOfflineQth === 'function') {
                try {
                    const idbHit = await window.AzIdb.lookupOfflineQth(lat, lon, { preferredRoad: road, maxDistM: 180 });
                    if (idbHit && idbHit.street) {
                        road = road || idbHit.street;
                        number = number || sanitizeStrictNum(idbHit.number);
                        corner = corner || idbHit.corner || '';
                        suburb = suburb || idbHit.suburb || '';
                        city = city || idbHit.city || '';
                        source = idbHit.source || 'indexeddb';
                    }
                } catch (_) {}
            }
            if (!road || /Sincronizando/i.test(road)) {
                try {
                    const rawCache = localStorage.getItem('azimute_last_valid_qth_v1') || localStorage.getItem('azimute_last_valid_qth');
                    if (rawCache) {
                        const c = JSON.parse(rawCache);
                        if (c && c.street) {
                            road = String(c.street).split(',')[0].replace(/\(esq\..*$/i, '').trim();
                            number = number || sanitizeStrictNum(c.number);
                            corner = corner || c.corner || '';
                            suburb = suburb || c.suburbRaw || '';
                            city = city || c.cityRaw || '';
                            source = 'cache-local';
                        }
                    }
                } catch (_) {}
            }

            if (road && !/Sincronizando/i.test(road) && o.applyUi !== false && (!trusted || !trusted.street)) {
                applyResolvedQthUi({
                    road: road,
                    resolvedNumber: number || '',
                    numberKind: number ? 'estimated' : 'none',
                    cornerRoad: corner || null,
                    suburb: suburb || 'Regiao Local',
                    city: city || 'Belo Horizonte',
                    qthSource: source,
                    lat: lat,
                    lon: lon,
                    acc: acc
                });
                trusted = window.azLatestTrustedQth && window.azLatestTrustedQth.value ? window.azLatestTrustedQth.value : trusted;
            }

            const sbEl = document.getElementById('statusBarQth');
            const fullStreet = (trusted && trusted.fullAddress)
                || (typeof azimuteLastStreet === 'string' && !/Sincronizando/i.test(azimuteLastStreet) ? azimuteLastStreet : '')
                || (window.AzContracts && typeof window.AzContracts.formatStreetWithNumber === 'function' && road
                    ? window.AzContracts.formatStreetWithNumber(road, number, corner, { allowSn: Boolean(trusted && trusted.baseVerifiedNoNumber) })
                    : (road ? (road + (number ? ', ' + number : '')) : 'QTH em apuracao'));
            const suburbLine = [suburb, city].filter(Boolean).join(' • ') || (sbEl && sbEl.textContent && sbEl.textContent.includes('•') ? sbEl.textContent.split('•').slice(1).join('•').trim() : '');

            const areaObj = azimuteCurrentClosestArea || {};
            const bpmCia = areaObj.unidade || (areaObj.battalion ? (areaObj.battalion + (areaObj.cia ? ' - ' + areaObj.cia : '')) : '--');

            let hospRank = null;
            try { hospRank = evaluateAzimuteHospitalRanking(lat, lon); } catch (_) {}
            const hospPick = hospRank ? (hospRank.closest || hospRank.indicated) : null;
            const hospDistStr = hospPick ? ('~' + hospPick.roadKmStr + ' km (~' + hospPick.mins + ' min)') : '--';
            const hospDisplay = hospPick ? (hospPick.nome + ' • ' + hospDistStr) : 'Aguardando GPS';

            return {
                road: road || fullStreet,
                number: number || '',
                fullStreet: fullStreet,
                corner: corner || '',
                reference: corner ? ('Esq. / Ref.: ' + corner) : (suburb ? ('Regiao: ' + suburb) : 'Referencia local offline'),
                suburb: suburb,
                city: city,
                suburbLine: suburbLine || '--',
                bpmCia: bpmCia,
                areaRede: areaObj.rede || '--',
                closestHospitalName: hospPick ? hospPick.nome : '--',
                closestHospitalDistKm: hospPick ? hospPick.roadKmStr : null,
                closestHospitalEtaMin: hospPick ? hospPick.mins : null,
                closestHospitalDisplay: hospDisplay,
                lat: Number(lat.toFixed(6)),
                lng: Number(lon.toFixed(6)),
                acc: acc,
                source: source
            };
        };

        if (!window._azNativeQthListenerBound) {
            window._azNativeQthListenerBound = true;
            window.addEventListener('az:native-qth', function (ev) {
                const d = ev && ev.detail ? ev.detail : null;
                if (!d || !d.road) return;
                const latVal = Number.isFinite(Number(d.lat)) ? Number(d.lat) : (azimuteLastGeoLat || -19.9162);
                const lonVal = Number.isFinite(Number(d.lon)) ? Number(d.lon) : (azimuteLastGeoLon || -44.0809);
                const subVal = azCleanQthSegment(d.suburb) || azimuteCurrentSuburb || '';
                const cityVal = azCleanQthSegment(d.city) || azimuteCurrentCity || '';
                const numVal = azCleanQthSegment(d.number);
                applyResolvedQthUi({
                    road: d.road,
                    resolvedNumber: numVal,
                    numberKind: numVal ? 'exact' : 'none',
                    cornerRoad: null,
                    suburb: subVal,
                    city: cityVal,
                    postcode: '',
                    qthSource: 'android-geocoder-service',
                    lat: latVal,
                    lon: lonVal,
                    acc: window.azimuteCurrentGps ? Math.round(window.azimuteCurrentGps.accuracy || 10) : 10
                });
                if (numVal && window.AzIdb && typeof window.AzIdb.recordAddressSample === 'function') {
                    window.AzIdb.recordAddressSample({
                        lat: latVal,
                        lon: lonVal,
                        street: d.road,
                        number: numVal,
                        suburb: subVal,
                        city: cityVal
                    }).catch(function () {});
                }
            });
        }

        function onAzimuteGpsError(err) {
            setGpsOnlineState(false, 'GPS Offline (Cache Local)');
            loadLastValidQthFromCache();
            setTimeout(() => {
                if (navigator.geolocation) {
                    startAzimuteLiveGps();
                }
            }, 6000);
        }

        window.addEventListener('online', () => {
            setGpsOnlineState(true, 'GPS');
            azimuteLastLookupTime = 0;
            startAzimuteLiveGps();
        });

        window.addEventListener('offline', () => {
            setGpsOnlineState(false, 'GPS Offline (Cache Local)');
            loadLastValidQthFromCache();
        });


        function formatCiaBatalhaoHeaderLabel(closestArea, suburbStr = '', streetStr = '') {
            const parts = String(suburbStr || '').replace(/\s*•\s*CEP:.*$/i, '').split('•').map(s => s.trim()).filter(Boolean);
            const subOnly = parts[0] || azimuteCurrentSuburb || '';
            const cityOnly = parts[1] || azimuteCurrentCity || '';
            const resolved = resolveTerritorialJurisdiction(subOnly, cityOnly);
            if (resolved && resolved.confirmed) {
                return resolved.headerLabel;
            }
            if (closestArea && closestArea.confirmed && closestArea.headerLabel) {
                return closestArea.headerLabel;
            }
            return resolved ? resolved.headerLabel : 'Batalhão não consta na base';
        }


        window.openCurrentNetworkBattalionModal = function() {
            const modal = document.getElementById('networkBattalionModal');
            const titleEl = document.getElementById('netModalTitle');
            const bodyEl = document.getElementById('netModalBody');
            if (!modal || !titleEl || !bodyEl) return;

            const areaObj = azimuteCurrentClosestArea;
            if (!areaObj || areaObj.confirmed === false) {
                titleEl.textContent = 'Jurisdição não confirmada';
                bodyEl.innerHTML = `
                    <div class="bg-[var(--az-bg)] p-3.5 rounded-xl border border-[rgba(255,255,255,0.07)] space-y-1.5">
                        <strong class="text-pmmg-khaki text-sm block">Batalhão não confirmado na base</strong>
                        <p class="text-xs text-gray-300"><strong>Local / Bairro atual:</strong> ${azimuteCurrentSuburb || 'Aguardando confirmação pelo GPS'}</p>
                        <p class="text-xs text-gray-400">O bairro ou coordenada atual ainda não consta com certeza na base territorial carregada. Consulte a aba Unidades para selecionar manualmente.</p>
                    </div>
                `;
                // modal ready
        modal.classList.remove('hidden');
                if (typeof lucide !== 'undefined') lucide.createIcons();
                return;
            }
            const unitLabel = areaObj.unidade || '';
            const shortRede = formatShortRedeName(areaObj.rede);
            const bpmMatch = unitLabel.match(/^(\d+º\s*BPM|BPTran)/i);
            const bpmName = areaObj.battalion || (bpmMatch ? bpmMatch[1] : '');

            titleEl.textContent = bpmName + ' • REDE: ' + shortRede;

            let unitData = null;
            if (typeof AZIMUTE_DB !== 'undefined' && AZIMUTE_DB) {
                const allUnits = [...(AZIMUTE_DB.rpm1 || []), ...(AZIMUTE_DB.rpm2 || [])];
                unitData = allUnits.find(u =>u.nome.toLowerCase() === bpmName.toLowerCase());
            }

            if (unitData && unitData.companhias && unitData.companhias.length >0) {
                bodyEl.innerHTML = `
                    <div class="bg-[var(--az-bg)] p-3 rounded-xl border border-[rgba(255,255,255,0.07)] space-y-1">
                        <div class="flex flex-wrap justify-between gap-2">
                            <strong class="text-pmmg-khaki text-sm">${unitData.nome} — ${unitData.cidade}</strong>
                            <span class="font-mono text-xs text-pmmg-gold font-bold">SOU: ${unitData.telefone_sou || '(31) 2191-6110'}</span>
                        </div>
                        <p class="text-[12px] text-gray-300"><strong>Sede:</strong> ${unitData.endereco_sede || ''}</p>
                        <p class="text-[12px] text-gray-400"><strong>Área Atual Detectada:</strong> ${unitLabel}</p>
                    </div>
                    <div class="space-y-2.5">
                        <h4 class="text-xs font-extrabold uppercase text-pmmg-khaki tracking-wider">Companhias, Bairros e Vias (${unitData.nome}):</h4>
                        ${unitData.companhias.map(c => `
                            <div class="bg-[var(--az-bg)] p-3 rounded-xl border border-[rgba(255,255,255,0.07)] space-y-1.5">
                                <div class="flex justify-between items-center border-b border-[rgba(255,255,255,0.07)] pb-1">
                                    <strong class="text-[var(--az-text-primary)] font-bold text-xs">${c.nome} • ${c.setor || ''}</strong>
                                    <span class="font-mono text-[12px] text-pmmg-khaki">${c.telefone || ''}</span>
                                </div>
                                <p class="text-[12px] text-gray-300"><strong>Sede:</strong> ${c.endereco || ''}</p>
                                <p class="text-[12px] text-gray-300"><strong>Bairros:</strong> ${(c.bairros || []).join(', ')}</p>
                                <p class="text-[12px] text-gray-400"><strong>Principais Vias:</strong> ${(c.vias || []).join(', ')}</p>
                            </div>
                        `).join('')}
                    </div>
                `;
            } else {
                bodyEl.innerHTML = `
                    <div class="bg-[var(--az-bg)] p-3.5 rounded-xl border border-[rgba(255,255,255,0.07)] space-y-1.5">
                        <div class="flex flex-wrap justify-between gap-2">
                            <strong class="text-pmmg-khaki text-sm">${unitData ? unitData.nome + ' — ' + unitData.cidade : bpmName}</strong>
                            <span class="font-mono text-xs text-pmmg-gold font-bold">SOU: ${unitData && unitData.telefone_sou ? unitData.telefone_sou : 'Consulte a gaveta da unidade'}</span>
                        </div>
                        <p class="text-xs text-gray-300"><strong>Área Detectada pelo GPS:</strong> ${unitLabel}</p>
                        <p class="text-xs text-gray-300"><strong>Sede:</strong> ${unitData && unitData.endereco_sede ? unitData.endereco_sede : 'Região Metropolitana de BH'}</p>
                        <p class="text-xs text-gray-400"><strong>Divisas:</strong> ${unitData && unitData.divisas ? unitData.divisas : 'Consulte o painel da unidade para detalhes territoriais.'}</p>
                    </div>
                `;
            }

            // modal ready
        modal.classList.remove('hidden');
            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        window.closeCurrentNetworkBattalionModal = function() {
            const modal = document.getElementById('networkBattalionModal');
            if (modal) modal.classList.add('hidden');
        };

        window.openNetworkUnitFullPanel = function() {
            const areaObj = azimuteCurrentClosestArea;
            closeCurrentNetworkBattalionModal();
            if (!areaObj || areaObj.confirmed === false) {
                if (typeof showView === 'function') showView('unidades');
                return;
            }
            const unitLabel = areaObj.unidade || '';
            const bpmMatch = unitLabel.match(/^(\d+º\s*BPM|BPTran)/i);
            const bpmName = areaObj.battalion || (bpmMatch ? bpmMatch[1] : '');
            if (bpmName.toUpperCase() === '18º BPM') {
                showView('18bpm');
            } else if (bpmName && typeof window.openBattalionPlaceholder === 'function') {
                window.openBattalionPlaceholder(bpmName, 'RMBH', 'Sede ' + bpmName);
            } else if (typeof showView === 'function') {
                showView('unidades');
            }
        };

        window.downloadCurrentNetworkOfflineData = function() {
            const areaObj = azimuteCurrentClosestArea;
            if (!areaObj || areaObj.confirmed === false) return;
            const unitLabel = areaObj.unidade || '';
            const shortRede = formatShortRedeName(areaObj.rede);
            const bpmMatch = unitLabel.match(/^(\d+º\s*BPM|BPTran)/i);
            const bpmName = areaObj.battalion || (bpmMatch ? bpmMatch[1] : '');
            const bodyEl = document.getElementById('netModalBody');
            const contentHtml = bodyEl ? bodyEl.innerHTML : '';

            const offlineDoc = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport"content="width=device-width, initial-scale=1.0">
<title>AZIMUTE Offline - ${bpmName} (${shortRede})</title>
<style>
  body { background:#0D0D0D; color:#F2F0EA; font-family:ui-monospace, Menlo, monospace; padding:20px; max-width:800px; margin:0 auto; }
  h1 { color:#C5A869; border-bottom:1px solid #332E24; padding-bottom:8px; }
  div { margin-bottom:10px; }
  strong { color:#C5A869; }
</style>
</head>
<body>
  <h1>AZIMUTE PMMG • Dados Offline: ${bpmName} (REDE: ${shortRede})</h1>
  <p>Gerado para consulta offline em: ${new Date().toLocaleString('pt-BR')}</p>
  ${contentHtml}

<\/body>
</html>`;

            const blob = new Blob([offlineDoc], { type: 'text/html;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `AZIMUTE-Offline-${bpmName.replace(/\s+/g, '')}.html`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() =>URL.revokeObjectURL(url), 1500);
            if (typeof showToast === 'function') showToast('Dados do ' + bpmName + 'baixados para consulta offline!');
        };


        function switchBattalionTab(unitNum, subId) {
            const num = String(unitNum || '18');
            document.querySelectorAll(`.sub${num}-content`).forEach(el => el.classList.add('hidden'));
            document.querySelectorAll(`.nav-${num}-tab`).forEach(el => {
                el.className = `nav-${num}-tab px-3.5 py-2 rounded-lg bg-[var(--az-bg)] text-gray-400 border border-[rgba(255,255,255,0.07)] hover:text-gray-200 font-medium flex items-center gap-1.5`;
            });

            const targetSub = document.getElementById(`sub${num}-${subId}`);
            if (targetSub) targetSub.classList.remove('hidden');
            if (subId === 'apoio' && typeof window.azInjectPrimeIntoBattalionView === 'function') {
                window.azInjectPrimeIntoBattalionView(num);
            }

            const activeTab = document.getElementById(`tab-${num}-${subId}`);
            if (activeTab) {
                activeTab.className = `nav-${num}-tab px-3.5 py-2 rounded-lg bg-[var(--az-surface)] text-pmmg-khaki border border-pmmg-gold font-extrabold flex items-center gap-1.5`;
            }
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }
        window.switchBattalionTab = switchBattalionTab;
        function switch18Tab(subId) { switchBattalionTab('18', subId); }
        function switch34Tab(subId) { switchBattalionTab('34', subId); }
        function switch5Tab(subId) { switchBattalionTab('5', subId); }
        function switch1Tab(subId) { switchBattalionTab('1', subId); }
        function switch41Tab(subId) { switchBattalionTab('41', subId); }
        function switch49Tab(subId) { switchBattalionTab('49', subId); }
        window.switch18Tab = switch18Tab;
        window.switch34Tab = switch34Tab;
        window.switch5Tab = switch5Tab;
        window.switch1Tab = switch1Tab;
        window.switch41Tab = switch41Tab;
        window.switch49Tab = switch49Tab;

        function openBattalionPlaceholder(name, region, address) {
            const targetNorm = String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            if (['18bpm', '34bpm', '5bpm', '1bpm', '16bpm', '41bpm', '49bpm'].includes(targetNorm)) {
                if (typeof window.showView === 'function') window.showView(targetNorm);
                return;
            }
            document.getElementById('skeletonTitle').textContent = name;
            document.getElementById('skeletonSubtitle').textContent = `${region} • Sede: ${address}`;
            document.getElementById('skeletonDesc').textContent = `Unidade pertencente à PMMG (${region}). Utilizará o esqueleto padrão com as teclas navegáveis primárias do 18º BPM.`;
            showView('skeleton');
            const activeBadge = document.getElementById('activeUnitBadge');
            const activeName = document.getElementById('activeUnitName');
            if (activeBadge) activeBadge.classList.remove('hidden');
            if (activeName) activeName.textContent = name;
        }

        const azFoldUnitSearch = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

        function filterBattalionContent(unitNum) {
            const num = String(unitNum || '18');
            const inp = document.getElementById(`internalSearch${num}`);
            const clearBtn = document.getElementById(`clear${num}SearchBtn`);
            const stats = document.getElementById(`internal${num}Stats`);
            const statsText = document.getElementById(`internal${num}StatsText`);
            if (!inp) return;

            const query = azFoldUnitSearch(inp.value.trim());
            if (query.length > 0) {
                if (clearBtn) clearBtn.classList.remove('hidden');
                document.querySelectorAll(`.sub${num}-content`).forEach(el => el.classList.remove('hidden'));

                const cards = document.querySelectorAll(`#view-${num}bpm .bg-[var(--az-surface)]`);
                let count = 0;

                cards.forEach(card => {
                    let text = card.dataset.azSearchText;
                    if (!text) {
                        text = azFoldUnitSearch(card.textContent || '');
                        card.dataset.azSearchText = text;
                    }
                    if (text.includes(query)) {
                        card.classList.remove('hidden');
                        const accBody = card.querySelector('.az-cia-acc-body');
                        if (accBody) accBody.classList.remove('hidden');
                        const ico = card.querySelector('[id^="icoCia-"]');
                        if (ico) ico.style.transform = 'rotate(180deg)';
                        count++;
                    } else {
                        card.classList.add('hidden');
                    }
                });

                if (stats) stats.classList.remove('hidden');
                if (statsText) statsText.textContent = `${count} item(ns) encontrado(s)`;
            } else {
                clearBattalionSearch(num);
            }
        }
        window.filterBattalionContent = filterBattalionContent;
        function filter18BpmContent() { filterBattalionContent('18'); }
        function filter34BpmContent() { filterBattalionContent('34'); }
        function filter5BpmContent() { filterBattalionContent('5'); }
        function filter1BpmContent() { filterBattalionContent('1'); }
        function filter41BpmContent() { filterBattalionContent('41'); }
        function filter49BpmContent() { filterBattalionContent('49'); }
        window.filter18BpmContent = filter18BpmContent;
        window.filter34BpmContent = filter34BpmContent;
        window.filter5BpmContent = filter5BpmContent;
        window.filter1BpmContent = filter1BpmContent;
        window.filter41BpmContent = filter41BpmContent;
        window.filter49BpmContent = filter49BpmContent;

        function azIsAutoCloseBoxesEnabled() {
            try {
                if (typeof getAzimuteUiSettings === 'function') {
                    const s = getAzimuteUiSettings();
                    if (s && typeof s.autoCloseBoxes === 'boolean') return s.autoCloseBoxes;
                }
                const raw = localStorage.getItem('azimute_ui_settings_v3');
                if (!raw) return true;
                const parsed = JSON.parse(raw);
                return parsed.autoCloseBoxes !== false;
            } catch (_) {
                return true;
            }
        }

        window.toggleUnitsRegionAccordion = function(regionKey) {
            const key = String(regionKey || '');
            const body = document.getElementById('regBody-' + key);
            const ico = document.getElementById('regIco-' + key);
            if (!body) return;
            const willOpen = body.classList.contains('hidden');
            if (willOpen) {
                document.querySelectorAll('#view-regioes [data-region-box]').forEach(box => {
                    const b = box.querySelector('[data-region-body]');
                    const i = box.querySelector('[data-region-ico]');
                    if (b && b !== body) b.classList.add('hidden');
                    if (i && i !== ico) i.style.transform = 'rotate(0deg)';
                });
            }
            body.classList.toggle('hidden', !willOpen);
            if (ico) ico.style.transform = willOpen ? 'rotate(180deg)' : 'rotate(0deg)';
        };

        function toggleBattalionCiaAccordion(unitNum, ciaKey) {
            const num = String(unitNum || '18');
            const body = document.getElementById('ciaBody-' + ciaKey);
            const hdr = document.getElementById('ciaHdr-' + ciaKey);
            const ico = document.getElementById('icoCia-' + ciaKey);
            if (!body) return;
            const willOpen = body.classList.contains('hidden');
            try {
                const s = typeof getAzimuteUiSettings === 'function' ? getAzimuteUiSettings() : null;
                const scopeSel = `#sub${num}-cias`;
                if (willOpen && azIsAutoCloseBoxesEnabled()) {
                    document.querySelectorAll(`${scopeSel} .az-cia-acc-body, ${scopeSel} [id^="ciaBody-"]`).forEach(el => {
                        if (el !== body) el.classList.add('hidden');
                    });
                    document.querySelectorAll(`${scopeSel} [id^="ciaHdr-"]`).forEach(el => {
                        if (el !== hdr) el.setAttribute('aria-expanded', 'false');
                    });
                    document.querySelectorAll(`${scopeSel} [id^="icoCia-"]`).forEach(el => {
                        if (el !== ico) el.style.transform = 'rotate(0deg)';
                    });
                }
            } catch (_) {}
            body.classList.toggle('hidden', !willOpen);
            if (hdr) hdr.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            if (ico) ico.style.transform = willOpen ? 'rotate(180deg)' : 'rotate(0deg)';
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }
        window.toggle18CiaAccordion = function(ciaKey) { toggleBattalionCiaAccordion('18', ciaKey); };
        window.toggle34CiaAccordion = function(ciaKey) { toggleBattalionCiaAccordion('34', ciaKey); };
        window.toggle5CiaAccordion = function(ciaKey) { toggleBattalionCiaAccordion('5', ciaKey); };
        window.toggle1CiaAccordion = function(ciaKey) { toggleBattalionCiaAccordion('1', ciaKey); };
        window.toggle41CiaAccordion = function(ciaKey) { toggleBattalionCiaAccordion('41', ciaKey); };
        window.toggle49CiaAccordion = function(ciaKey) { toggleBattalionCiaAccordion('49', ciaKey); };

        window.toggleDrawerCiaAccordion = function(drawerId) {
            const body = document.getElementById('drawerCiaBody-' + drawerId);
            const hdr = document.getElementById('drawerCiaHdr-' + drawerId);
            const ico = document.getElementById('icoDrawerCia-' + drawerId);
            if (!body) return;
            const willOpen = body.classList.contains('hidden');
            try {
                const s = typeof getAzimuteUiSettings === 'function' ? getAzimuteUiSettings() : null;
                if (willOpen && azIsAutoCloseBoxesEnabled()) {
                    document.querySelectorAll('#drawerDynamicBody .az-drawer-cia-acc-body').forEach(el => {
                        if (el !== body) el.classList.add('hidden');
                    });
                    document.querySelectorAll('#drawerDynamicBody [id^="drawerCiaHdr-"]').forEach(el => {
                        if (el !== hdr) el.setAttribute('aria-expanded', 'false');
                    });
                    document.querySelectorAll('#drawerDynamicBody [id^="icoDrawerCia-"]').forEach(el => {
                        if (el !== ico) el.style.transform = 'rotate(0deg)';
                    });
                }
            } catch (_) {}
            body.classList.toggle('hidden', !willOpen);
            if (hdr) hdr.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            if (ico) ico.style.transform = willOpen ? 'rotate(180deg)' : 'rotate(0deg)';
            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        window.toggleCiaMoreBairros = function(ciaId) {
            const box = document.getElementById('moreBairros-' + ciaId);
            const btn = document.getElementById('btnMoreBairros-' + ciaId);
            if (!box) return;
            const isHidden = box.classList.contains('hidden');
            if (isHidden) {
                box.classList.remove('hidden');
                box.classList.add('flex');
                if (btn) btn.textContent = 'Ver menos';
            } else {
                box.classList.add('hidden');
                box.classList.remove('flex');
                const totalExtra = box.querySelectorAll('a, span').length;
                if (btn) btn.textContent = totalExtra > 0 ? `Ver mais (${totalExtra})` : 'Ver mais';
            }
        };

        window.toggleUnitsSearchBox = function(wrapperId, inputId) {
            const wrap = document.getElementById(wrapperId);
            const inp = document.getElementById(inputId);
            if (!wrap) return;
            const willOpen = wrap.classList.contains('hidden');
            if (willOpen) {
                wrap.classList.remove('hidden');
                wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                if (inp) setTimeout(() => inp.focus(), 80);
            } else {
                wrap.classList.add('hidden');
            }
        };

        window.syncUnitsSearchWithGlobal = function(val, localDropId) {
            const gInp = document.getElementById('globalSearch');
            const gDrop = document.getElementById('globalSearchDropdown');
            const localDrop = document.getElementById(localDropId);
            if (!gInp || !localDrop) return;
            const q = (val || '').trim();
            if (q.length < 2) {
                localDrop.classList.add('hidden');
                localDrop.innerHTML = '';
                return;
            }
            gInp.value = q;
            handleGlobalSearch();
            if (gDrop && !gDrop.classList.contains('hidden')) {
                localDrop.innerHTML = gDrop.innerHTML;
                localDrop.classList.remove('hidden');
                gDrop.classList.add('hidden');
                azimuteRefreshIcons(localDrop);
            } else {
                localDrop.classList.add('hidden');
            }
        };

        window.clearUnitsLocalSearch = function(inputId, localDropId) {
            const inp = document.getElementById(inputId);
            const drop = document.getElementById(localDropId);
            if (inp) {
                inp.value = '';
                inp.focus();
            }
            if (drop) {
                drop.classList.add('hidden');
                drop.innerHTML = '';
            }
        };

        function clearBattalionSearch(unitNum) {
            const num = String(unitNum || '18');
            const inp = document.getElementById(`internalSearch${num}`);
            const clearBtn = document.getElementById(`clear${num}SearchBtn`);
            const stats = document.getElementById(`internal${num}Stats`);
            if (inp) inp.value = '';
            if (clearBtn) clearBtn.classList.add('hidden');
            if (stats) stats.classList.add('hidden');
            document.querySelectorAll(`#view-${num}bpm .bg-[var(--az-surface)]`).forEach(card => card.classList.remove('hidden'));
            document.querySelectorAll(`#sub${num}-cias .az-cia-acc-body`).forEach(el => el.classList.add('hidden'));
            document.querySelectorAll(`#sub${num}-cias [id^="ciaHdr-"]`).forEach(el => el.setAttribute('aria-expanded', 'false'));
            document.querySelectorAll(`#sub${num}-cias [id^="icoCia-"]`).forEach(el => el.style.transform = 'rotate(0deg)');
            switchBattalionTab(num, 'cias');
        }
        window.clearBattalionSearch = clearBattalionSearch;
        function clear18Search() { clearBattalionSearch('18'); }
        function clear34Search() { clearBattalionSearch('34'); }
        function clear5Search() { clearBattalionSearch('5'); }
        function clear1Search() { clearBattalionSearch('1'); }
        function clear41Search() { clearBattalionSearch('41'); }
        function clear49Search() { clearBattalionSearch('49'); }
        window.clear18Search = clear18Search;
        window.clear34Search = clear34Search;
        window.clear5Search = clear5Search;
        window.clear1Search = clear1Search;
        window.clear41Search = clear41Search;
        window.clear49Search = clear49Search;


        let AZIMUTE_DB = null;
        let currentDrawerUnit = null;
        let lockScreenNotifyEnabled = false;



        async function azDirectMapCacheStats() {
            if (typeof caches === 'undefined') return null;
            const cache = await caches.open('azimute-map-tiles-v1');
            const keys = await cache.keys();
            let bytes = 0;
            for (let i = 0; i < keys.length; i++) {
                const r = await cache.match(keys[i]);
                if (!r) continue;
                const lh = r.headers && r.headers.get ? Number(r.headers.get('content-length')) : 0;
                bytes += (Number.isFinite(lh) && lh > 0) ? lh : 20480;
            }
            return { count: keys.length, max: 6000, mb: (bytes / (1024 * 1024)).toFixed(1) };
        }

        window.azRefreshMapCacheStats = function() {
            const cEl = document.getElementById('azMapCacheCountTxt');
            const sEl = document.getElementById('azMapCacheSizeTxt');
            const tEl = document.getElementById('azMapCacheStatusTxt');
            const renderStats = (stats) => {
                if (cEl) cEl.textContent = stats.count + ' / ' + stats.max;
                if (sEl) sEl.textContent = stats.mb + ' MB';
                if (tEl) tEl.textContent = 'Os mapas visualizados ficam salvos no aparelho e abrem sem baixar de novo (limite de ' + stats.max + ' blocos).';
                if (typeof window.azRefreshDataCleanupStats === 'function') window.azRefreshDataCleanupStats(stats);
            };
            azSwRequest({ type: 'GET_MAP_CACHE_STATS' }).then(res => {
                if (res && res.ok && res.stats) {
                    renderStats(res.stats);
                    return;
                }
                return azDirectMapCacheStats().then(st => st && renderStats(st));
            }).catch(() => {
                azDirectMapCacheStats().then(st => {
                    if (st) {
                        renderStats(st);
                    } else {
                        if (cEl) cEl.textContent = '0 / 6000';
                        if (sEl) sEl.textContent = '0.0 MB';
                        if (tEl) tEl.textContent = 'Cache de blocos vazio ou aguardando ativação offline.';
                    }
                }).catch(() => {
                    if (cEl) cEl.textContent = '--';
                    if (sEl) sEl.textContent = '--';
                    if (tEl) tEl.textContent = 'Cache offline indisponível neste contexto.';
                });
            });
        };

        window.azClearMapCache = function() {
            const clearFallback = () => {
                try { localStorage.removeItem('az_map_precache_last_v1'); } catch (_) {}
                if (typeof caches !== 'undefined') {
                    return caches.delete('azimute-map-tiles-v1').then(() => caches.open('azimute-map-tiles-v1')).then(() => true).catch(() => false);
                }
                return Promise.resolve(false);
            };
            azSwRequest({ type: 'CLEAR_MAP_CACHE' }).then(res => {
                return clearFallback().then(() => {
                    if (typeof showToast === 'function') showToast(res && res.ok ? 'Cache do mapa limpo.' : 'Cache local do mapa limpo.');
                    window.azRefreshMapCacheStats();
                });
            }).catch(() => {
                clearFallback().then(ok => {
                    if (typeof showToast === 'function') showToast(ok ? 'Cache do mapa limpo.' : 'Nada para limpar no cache de mapa.');
                    window.azRefreshMapCacheStats();
                });
            });
        };

        // Pré-carregamento gentil em segundo plano (OpenFreeMap + Satélite Esri CORS + CartoDB) e download manual de setor
        (function initOfflineSectorPrecacher() {
            let precacheCancelled = false;
            let precacheRunning = false;
            let mapInteracting = false;
            let idleResumeTimer = null;

            const PRECACHE_POLICY_KEY = 'az_map_precache_data_policy_v1';
            window.azGetMapPrecacheDataPolicy = function() {
                try {
                    const v = localStorage.getItem(PRECACHE_POLICY_KEY);
                    if (v === 'wifi_only' || v === 'wifi_and_mobile' || v === 'off') return v;
                } catch (_) {}
                return 'wifi_and_mobile';
            };
            window.azSyncMapPrecachePolicyUi = function() {
                const val = window.azGetMapPrecacheDataPolicy();
                ['azMapPrecacheDataSelect', 'azOfflineMobileDataSelect'].forEach((id) => {
                    const el = document.getElementById(id);
                    if (el && el.value !== val) el.value = val;
                });
            };
            window.azSetMapPrecacheDataPolicy = function(policy) {
                const clean = (policy === 'wifi_only' || policy === 'off') ? policy : 'wifi_and_mobile';
                try { localStorage.setItem(PRECACHE_POLICY_KEY, clean); } catch (_) {}
                window.azSyncMapPrecachePolicyUi();
                if (clean !== 'off' && typeof window.azScheduleAutoSectorPrecache === 'function') {
                    window.azScheduleAutoSectorPrecache();
                }
                return clean;
            };

            function isPrecacheNetworkAllowed(isManual) {
                if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                    return { ok: false, reason: 'Sem conexão de rede para baixar mapa offline.' };
                }
                if (isManual) return { ok: true, reason: '' };
                const policy = window.azGetMapPrecacheDataPolicy();
                if (policy === 'off') {
                    return { ok: false, reason: 'Pré-carga automática desativada em Ajustes.' };
                }
                const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
                if (conn && (conn.saveData || conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g')) {
                    return { ok: false, reason: 'Economia de dados / rede 2G detectada.' };
                }
                if (policy === 'wifi_only' && conn && conn.type && conn.type !== 'wifi' && conn.type !== 'ethernet') {
                    return { ok: false, reason: 'Aguardando Wi-Fi (dados móveis bloqueados na pré-carga).' };
                }
                return { ok: true, reason: '' };
            }

            async function azDirectPrecacheUrls(urls) {
                if (typeof caches === 'undefined') return 0;
                const cache = await caches.open('azimute-map-tiles-v1');
                let stored = 0;
                const queue = Array.isArray(urls) ? urls.filter(Boolean) : [];
                const workers = Math.min(6, Math.max(1, queue.length));
                let idx = 0;
                async function worker() {
                    while (idx < queue.length) {
                        const url = queue[idx++];
                        try {
                            const hit = await cache.match(url);
                            if (hit) { stored++; continue; }
                            const resp = await fetch(url, { mode: 'cors' });
                            if (resp && (resp.ok || resp.type === 'opaque')) {
                                await cache.put(url, resp);
                                stored++;
                            }
                        } catch (_) {}
                    }
                }
                await Promise.all(Array.from({ length: workers }, worker));
                return stored;
            }

            async function azResolveCoreStyleAssets() {
                const styleUrls = [
                    'https://tiles.openfreemap.org/styles/dark',
                    'https://tiles.openfreemap.org/styles/liberty'
                ];
                const coreUrls = new Set(styleUrls);
                coreUrls.add('https://tiles.openfreemap.org/planet');
                const fontStacks = ['Noto Sans Regular', 'Noto Sans Bold', 'Noto Sans Italic'];
                const fontRanges = ['0-255.pbf', '256-511.pbf'];
                for (let si = 0; si < styleUrls.length; si++) {
                    const su = styleUrls[si];
                    try {
                        let jsonObj = null;
                        if (typeof caches !== 'undefined') {
                            const c = await caches.open('azimute-map-tiles-v1');
                            const hit = await c.match(su);
                            if (hit && hit.ok) jsonObj = await hit.clone().json().catch(() => null);
                        }
                        if (!jsonObj && typeof fetch === 'function') {
                            const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
                            const tm = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 4500) : null;
                            const r = await fetch(su, { mode: 'cors', signal: ctrl ? ctrl.signal : undefined }).catch(() => null);
                            if (tm) clearTimeout(tm);
                            if (r && r.ok) {
                                if (typeof caches !== 'undefined') {
                                    caches.open('azimute-map-tiles-v1').then((c) => c.put(su, r.clone())).catch(() => {});
                                }
                                jsonObj = await r.json().catch(() => null);
                            }
                        }
                        if (jsonObj && typeof jsonObj === 'object') {
                            if (jsonObj.sources && typeof jsonObj.sources === 'object') {
                                Object.keys(jsonObj.sources).forEach((k) => {
                                    const s = jsonObj.sources[k];
                                    if (s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url)) coreUrls.add(s.url);
                                });
                            }
                            if (typeof jsonObj.sprite === 'string' && /^https?:\/\//i.test(jsonObj.sprite)) {
                                coreUrls.add(jsonObj.sprite + '.json');
                                coreUrls.add(jsonObj.sprite + '.png');
                                coreUrls.add(jsonObj.sprite + '@2x.json');
                                coreUrls.add(jsonObj.sprite + '@2x.png');
                            }
                            if (typeof jsonObj.glyphs === 'string' && /^https?:\/\//i.test(jsonObj.glyphs)) {
                                fontStacks.forEach((fs) => {
                                    fontRanges.forEach((rg) => {
                                        coreUrls.add(jsonObj.glyphs.replace('{fontstack}', encodeURIComponent(fs)).replace('{range}', rg));
                                    });
                                });
                            }
                        }
                    } catch (_) {}
                }
                return Array.from(coreUrls);
            }

            function setSectorUi(statusText, done, total, active) {
                const st = document.getElementById('azOfflineSectorStatus');
                const ajSt = document.getElementById('azAjustesOfflineSectorStatus');
                const mlSt = document.getElementById('azMapLayersOfflineStatus');
                const wrap = document.getElementById('azOfflineSectorProgressWrap');
                const fill = document.getElementById('azOfflineSectorFill');
                const txt = document.getElementById('azOfflineSectorProgTxt');
                const cancelBtn = document.getElementById('azOfflineSectorCancelBtn');
                const startBtn = document.getElementById('azOfflineSectorBtn');
                const ajBtn = document.getElementById('azAjustesDownloadSectorBtn');
                const mlBtn = document.getElementById('azGeoOfflineDownloadBtn');
                if (st && statusText) st.textContent = statusText;
                if (ajSt && statusText) ajSt.textContent = statusText;
                if (mlSt && statusText) mlSt.textContent = statusText;
                if (wrap) wrap.classList.toggle('hidden', !active && total === 0);
                if (cancelBtn) cancelBtn.classList.toggle('hidden', !active);
                if (startBtn) startBtn.disabled = Boolean(active);
                if (ajBtn) ajBtn.disabled = Boolean(active);
                if (mlBtn) mlBtn.disabled = Boolean(active);
                if (fill && total > 0) fill.style.width = Math.min(100, Math.round((done / total) * 100)) + '%';
                if (txt && total > 0) txt.textContent = done + ' / ' + total + ' blocos';
                if (window.AzRuntime && window.AzRuntime.events && typeof window.AzRuntime.events.emit === 'function') {
                    try { window.AzRuntime.events.emit('map:warmup', { statusText, done, total, active: Boolean(active) }); } catch (_) {}
                }
            }

            function latLngToTile(lat, lng, z) {
                const n = Math.pow(2, z);
                const x = Math.floor(((lng + 180) / 360) * n);
                const latRad = (lat * Math.PI) / 180;
                const y = Math.floor((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n);
                return { x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)) };
            }

            function buildSectorTileUrls(lat, lng, isManualHighDef) {
                const urls = [
                    'https://tiles.openfreemap.org/styles/liberty',
                    'https://tiles.openfreemap.org/styles/dark'
                ];
                const seen = new Set(urls);
                function addUrl(u) {
                    if (!seen.has(u)) { seen.add(u); urls.push(u); }
                }
                const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180));
                function addGrid(z, radiusKm, template) {
                    const dLat = radiusKm / 111.32;
                    const dLng = radiusKm / (111.32 * cosLat);
                    const tl = latLngToTile(lat + dLat, lng - dLng, z);
                    const br = latLngToTile(lat - dLat, lng + dLng, z);
                    for (let x = tl.x; x <= br.x; x++) {
                        for (let y = tl.y; y <= br.y; y++) {
                            addUrl(template.replace('{z}', z).replace('{x}', x).replace('{y}', y));
                            if (urls.length >= (isManualHighDef ? 360 : 170)) return;
                        }
                    }
                }
                // Camada Clara vetorial (z12-z14 cobrem a cidade inteira com nitidez até z19)
                [12, 13, 14].forEach(z => addGrid(z, isManualHighDef ? 4.5 : 3.2, 'https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'));
                // Camada Satélite CORS + rótulos
                const satZooms = isManualHighDef ? [13, 14, 15, 16, 17] : [13, 14, 15];
                satZooms.forEach(z => {
                    const rKm = z >= 16 ? 1.2 : (z === 15 ? 1.8 : 3.0);
                    addGrid(z, rKm, 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}');
                    if (z <= 16) addGrid(z, rKm, 'https://a.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}@2x.png');
                });
                return urls;
            }

            function bindPauseListeners() {
                const m = window.azGeoMap;
                if (!m || typeof m.on !== 'function' || m._azPrecachePauseBound) return;
                m._azPrecachePauseBound = true;
                const onStart = () => {
                    mapInteracting = true;
                    if (idleResumeTimer) { clearTimeout(idleResumeTimer); idleResumeTimer = null; }
                };
                const onEnd = () => {
                    if (idleResumeTimer) clearTimeout(idleResumeTimer);
                    idleResumeTimer = setTimeout(() => { mapInteracting = false; }, 1200);
                };
                m.on('movestart', onStart);
                m.on('zoomstart', onStart);
                m.on('moveend', onEnd);
                m.on('zoomend', onEnd);
            }

            window.azCancelSectorDownload = function() {
                precacheCancelled = true;
                setSectorUi('Download cancelado.', 0, 0, false);
            };

            window.azStartSectorDownload = async function(isManual) {
                if (precacheRunning) return;
                const netAllow = isPrecacheNetworkAllowed(Boolean(isManual));
                if (!netAllow.ok) {
                    setSectorUi(netAllow.reason, 0, 0, false);
                    if (isManual && typeof showToast === 'function') showToast(netAllow.reason);
                    return;
                }
                const hasSwCtrl = Boolean(navigator.serviceWorker && navigator.serviceWorker.controller);
                const hasCacheApi = typeof caches !== 'undefined';
                if (!hasSwCtrl && !hasCacheApi) {
                    if (isManual && typeof showToast === 'function') showToast('Cache offline indisponível neste contexto.');
                    setSectorUi('Cache offline indisponível neste contexto.', 0, 0, false);
                    return;
                }
                let lat = typeof azimuteLastGeoLat === 'number' ? azimuteLastGeoLat : -19.9191;
                let lng = typeof azimuteLastGeoLon === 'number' ? azimuteLastGeoLon : -43.9386;
                if (window.azGeoMap && typeof window.azGeoMap.getCenter === 'function') {
                    const c = window.azGeoMap.getCenter();
                    if (c && typeof c.lat === 'number') { lat = c.lat; lng = c.lng; }
                }
                bindPauseListeners();
                precacheCancelled = false;
                precacheRunning = true;
                let done = 0;
                const coreAssets = await azResolveCoreStyleAssets().catch(() => []);
                const tileUrls = buildSectorTileUrls(lat, lng, Boolean(isManual));
                const seenAll = new Set();
                const urls = [];
                coreAssets.concat(tileUrls).forEach((u) => {
                    if (u && !seenAll.has(u)) { seenAll.add(u); urls.push(u); }
                });
                const total = urls.length;
                setSectorUi(isManual ? 'Baixando setor atual em alta definição...' : 'Aquecendo motor do mapa em segundo plano...', 0, total, true);
                if (typeof window.azPreloadMapEngine === 'function') {
                    try { window.azPreloadMapEngine(); } catch (_) {}
                }

                try {
                    const CHUNK = 6;
                    for (let i = 0; i < urls.length; i += CHUNK) {
                        if (precacheCancelled) break;
                        while (mapInteracting && !precacheCancelled) {
                            await new Promise(r => setTimeout(r, 350));
                        }
                        if (precacheCancelled) break;
                        const slice = urls.slice(i, i + CHUNK);
                        await azDirectPrecacheUrls(slice).catch(() => 0);
                        if (hasSwCtrl) {
                            azSwRequest({ type: 'PRECACHE_MAP_URLS', urls: slice }).catch(() => null);
                        }
                        done += slice.length;
                        setSectorUi(isManual ? ('Salvando blocos (' + done + '/' + total + ')...') : ('Aquecendo mapa (' + done + '/' + total + ')...'), done, total, true);
                    }
                    if (!precacheCancelled) {
                        try { localStorage.setItem('az_map_precache_last_v1', JSON.stringify({ lat, lng, ts: Date.now() })); } catch (_) {}
                        setSectorUi('Motor do mapa aquecido (' + done + ' blocos em cache).', total, total, false);
                        if (typeof window.azRefreshMapCacheStats === 'function') window.azRefreshMapCacheStats();
                        if (isManual && typeof showToast === 'function') showToast('Setor salvo para uso offline!');
                    }
                } finally {
                    precacheRunning = false;
                }
            };

            let precacheScheduleTimer = null;
            async function hasWarmCoreCache() {
                if (typeof caches === 'undefined') return false;
                try {
                    const c = await caches.open('azimute-map-tiles-v1');
                    const keys = await c.keys();
                    if (!keys || keys.length < 24) return false;
                    const hasStyle = await c.match('https://tiles.openfreemap.org/styles/dark');
                    const hasPlanet = await c.match('https://tiles.openfreemap.org/planet');
                    return Boolean(hasStyle && hasPlanet);
                } catch (_) {
                    return false;
                }
            }

            window.azScheduleAutoSectorPrecache = function(opts) {
                const o = opts || {};
                if (precacheRunning) return;
                const netAllow = isPrecacheNetworkAllowed(false);
                if (!netAllow.ok) {
                    setSectorUi(netAllow.reason, 0, 0, false);
                    return;
                }
                if (!(navigator.serviceWorker && navigator.serviceWorker.controller) && typeof caches === 'undefined') return;
                if (precacheScheduleTimer) clearTimeout(precacheScheduleTimer);
                precacheScheduleTimer = setTimeout(async () => {
                    precacheScheduleTimer = null;
                    if (precacheRunning) return;
                    try {
                        const warmOk = await hasWarmCoreCache();
                        if (warmOk && !o.force) {
                            const last = JSON.parse(localStorage.getItem('az_map_precache_last_v1') || 'null');
                            const lat = typeof azimuteLastGeoLat === 'number' ? azimuteLastGeoLat : -19.9191;
                            const lng = typeof azimuteLastGeoLon === 'number' ? azimuteLastGeoLon : -43.9386;
                            if (last && typeof last.lat === 'number') {
                                const dLat = (lat - last.lat) * 111.32;
                                const dLng = (lng - last.lng) * 111.32 * Math.cos((lat * Math.PI) / 180);
                                if (Math.hypot(dLat, dLng) < 2.0) return;
                            }
                        }
                    } catch (_) {}
                    window.azStartSectorDownload(false);
                }, o.boot ? 1100 : 1200);
            };
            const scheduleBootWarmup = () => {
                window.azSyncMapPrecachePolicyUi();
                const curHost = (typeof location !== 'undefined' && location.hostname) || '';
                const isTestLoop = curHost === '127.0.0.1' && !/Android/i.test((typeof navigator !== 'undefined' && navigator.userAgent) || '');
                if (!isTestLoop) {
                    window.azScheduleAutoSectorPrecache({ boot: true });
                }
            };
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', scheduleBootWarmup);
            } else {
                scheduleBootWarmup();
            }
        })();

        // Carrega e unifica todos os JSONs de Batalhões do repositório (1ª RPM, 2ª RPM, 1º BPM, 22º BPM, etc.)
        function normalizeBattalionRecord(raw, defaultCity) {
            if (!raw || typeof raw !== 'object') return null;
            const nome = (raw.nome || raw.unidade || raw.batalhao || '').trim();
            if (!nome) return null;

            const ciasRaw = Array.isArray(raw.companhias) ? raw.companhias : (Array.isArray(raw.cias) ? raw.cias : []);
            const companhias = ciasRaw.map(c => ({
                nome: c.nome || c.cia || 'Cia PM',
                setor: c.setor || c.nome || '',
                endereco: c.endereco || (typeof c.sede === 'string' ? c.sede : (c.sede && c.sede.endereco ? c.sede.endereco : '')),
                telefone: c.telefone || (Array.isArray(c.telefones) ? c.telefones.join(' / ') : (c.telefones || '')),
                bairros: Array.isArray(c.bairros) ? c.bairros : [],
                vias: Array.isArray(c.vias) ? c.vias : (Array.isArray(c.corredores) ? c.corredores : [])
            }));

            const saudeDelegacias = [];
            if (Array.isArray(raw.saude_delegacias)) saudeDelegacias.push(...raw.saude_delegacias);
            if (Array.isArray(raw.delegacias_apoio)) {
                raw.delegacias_apoio.forEach(d => saudeDelegacias.push({
                    tipo: 'Delegacia / Deplan',
                    nome: d.nome || d.unidade || 'Delegacia de Apoio',
                    endereco: d.endereco || '',
                    telefone: d.telefone || ''
                }));
            }
            if (Array.isArray(raw.hospitais)) {
                raw.hospitais.forEach(h => saudeDelegacias.push({
                    tipo: 'Saúde / Hospital',
                    nome: h.nome || 'Hospital / UPA',
                    endereco: h.endereco || '',
                    telefone: h.telefone || ''
                }));
            }

            const apoioAbastecimento = Array.isArray(raw.apoio_abastecimento) ? [...raw.apoio_abastecimento] : [];
            if (Array.isArray(raw.bscs)) {
                raw.bscs.forEach(b => apoioAbastecimento.push({
                    nome: b.nome || 'Base de Segurança Comunitária (BSC)',
                    endereco: b.endereco || '',
                    maps_url: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((b.endereco || b.nome || '') + ' MG')
                }));
            }
            if (Array.isArray(raw.bases_comunitarias)) {
                raw.bases_comunitarias.forEach(b => apoioAbastecimento.push({
                    nome: (b.cia ? b.cia + ' • ' : '') + 'Base Comunitária',
                    endereco: b.local || b.endereco || '',
                    maps_url: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((b.local || b.endereco || '') + ' MG')
                }));
            }

            const sedeAddr = raw.endereco_sede
                || (typeof raw.sede === 'string' ? raw.sede : (raw.sede && raw.sede.endereco ? raw.sede.endereco : ''))
                || raw.endereco
                || '';
            const sedeTel = raw.telefone_sou
                || raw.telefone
                || (raw.sede && Array.isArray(raw.sede.telefones) ? raw.sede.telefones.join(' / ') : '')
                || '';
            const rawRede = (raw.rede_radio || raw.rede || '').trim();
            const normRede = rawRede
                ? (/^REDE:/i.test(rawRede) ? rawRede : ('REDE: ' + rawRede.replace(/(\d+)\s*BPM/i, '$1º BPM')))
                : ('REDE: ' + nome);

            return {
                nome,
                cidade: raw.cidade || defaultCity || 'RMBH',
                regiao: raw.regiao || raw.rpm || defaultCity || 'RMBH',
                rede_radio: normRede,
                endereco_sede: sedeAddr,
                telefone_sou: sedeTel,
                isSummaryOnly: Boolean(raw.isSummaryOnly),
                status: raw.isSummaryOnly ? 'Nenhuma unidade cadastrada ainda' : ('Dados Carregados • ' + companhias.length + ' Cia(s)'),
                companhias,
                apoio_abastecimento: apoioAbastecimento,
                divisas: Array.isArray(raw.divisas) ? raw.divisas.join(' • ') : (raw.divisas || (Array.isArray(raw.limites) ? raw.limites.join(' • ') : '')),
                saude_delegacias: saudeDelegacias,
                contatos: Array.isArray(raw.contatos) ? raw.contatos : []
            };
        }

        // Base embutida no padrão completo do 18º BPM para os batalhões da 1ª e 2ª RPM (sobrescrita automaticamente se JSON externo tiver mais Cias)
        const AZIMUTE_EMBEDDED_BATTALIONS = [
            {
                nome: "22º BPM",
                cidade: "Belo Horizonte",
                regiao: "1ª RPM • Capital",
                rede_radio: "REDE: 1ª RPM / 22º BPM A",
                endereco_sede: "Avenida Arthur Bernardes, 1337 – Santa Lúcia, Belo Horizonte - MG",
                telefone_sou: "(31) 2123-1800 / (31) 3284-8445",
                companhias: [
                    { nome: "124ª Cia PM", setor: "Santa Lúcia / Belvedere / Papagaio", endereco: "Avenida Arthur Bernardes, 1337 – Santa Lúcia", telefone: "(31) 2123-1809", bairros: ["Morro do Papagaio", "Santa Lúcia", "Santo Antônio", "Belvedere", "Santa Rita de Cássia", "Vila Barragem Santa Lúcia", "Vila Estrela", "Cidade Jardim", "São Bento", "São Pedro"], vias: ["Av. Raja Gabaglia", "Av. Nossa Senhora do Carmo", "Av. Arthur Bernardes", "Av. Luiz Paulo Franco"] },
                    { nome: "125ª Cia PM", setor: "Prado / Gutierrez / Grajaú / Morro das Pedras", endereco: "Rua Oscar Trompowsky, 1396 - Grajaú", telefone: "(31) 3371-4488 / (31) 3332-4343", bairros: ["Prado", "Morro das Pedras", "Nova Suíssa", "Gutierrez", "Calafate", "Vila Santa Sofia", "Vila São Jorge", "Vila Leonina", "Jardim América", "Nova Granada", "Barroca", "Grajaú"], vias: ["Av. Silva Lobo", "Av. Francisco Sá", "Av. Barão Homem de Melo", "Av. Amazonas", "Av. Tereza Cristina"] },
                    { nome: "127ª Cia PM", setor: "Serra / Sion / Cruzeiro / Mangabeiras", endereco: "Rua Trifana, 839 - Serra", telefone: "(31) 3282-7393", bairros: ["Aglomerado da Serra", "Serra", "Sion", "Cruzeiro", "Vila Nossa Senhora de Fátima", "Vila Marçola", "Vila Santana do Cafezal", "Mangabeiras", "São Lucas", "Carmo", "Anchieta"], vias: ["Av. Afonso Pena (trecho sul)", "Av. do Contorno", "Av. Prudente de Morais", "Av. Mem de Sá"] },
                    { nome: "128ª Cia PM", setor: "Alto Vera Cruz / Taquaril / Santa Efigênia", endereco: "Região Leste / Centro-Sul - BH", telefone: "(31) 2123-1814", bairros: ["Alto Vera Cruz", "Paraíso", "Saudade", "Esplanada", "Conjunto Taquaril", "Santa Efigênia", "Pompéia"], vias: ["Av. dos Andradas", "Av. Mem de Sá", "Av. Jefferson Coelho da Silva"] }
                ],
                apoio_abastecimento: [
                    { nome: "124ª Cia • Base Comunitária Belvedere", endereco: "Av. Luiz Paulo Franco (em frente ao nº 678) - Belvedere, BH", maps_url: "https://www.google.com/maps/search/?api=1&query=Avenida+Luiz+Paulo+Franco+678+Belvedere+BH" },
                    { nome: "Sede 22º BPM (Santa Lúcia)", endereco: "Av. Arthur Bernardes, 1337 - Santa Lúcia, BH", maps_url: "https://www.google.com/maps/search/?api=1&query=Avenida+Arthur+Bernardes+1337+Santa+Lucia+BH" }
                ],
                divisas: "1º BPM (Santa Efigênia) • 5º BPM (Gameleira / Oeste) • 16º BPM (Santa Tereza / Leste) • 34º BPM (Caiçaras / Noroeste) • 41º BPM (Barreiro) • 61º BPM (Sabará) • 1ª Cia PM Ind (Nova Lima)",
                saude_delegacias: [
                    { tipo: "Saúde / Trauma", nome: "Hospital João XXIII (FHEMIG)", endereco: "Av. Professor Alfredo Balena, 400 - Santa Efigênia, BH", telefone: "(31) 3239-9200" },
                    { tipo: "Saúde / Referência", nome: "Hospital Mater Dei Santo Agostinho", endereco: "Rua Mato Grosso, 1100 - Santo Agostinho, BH", telefone: "(31) 3339-9000" },
                    { tipo: "Condução / Plantão 24h (124ª e 125ª Cias)", nome: "DEPLAN 3 (CEFLAN III) — Barreiro", endereco: "Av. Sinfrônio Brochado, 940 - Barreiro, BH", telefone: "(31) 3389-4200" },
                    { tipo: "Condução / Plantão 24h (127ª e 128ª Cias)", nome: "DEPLAN 1 (CEFLAN I) — Leste / Centro-Sul", endereco: "Rua Pouso Alegre, 417 - Floresta, BH", telefone: "(31) 3429-9300" },
                    { tipo: "Condução / Plantão 24h (DEAM — Mulher)", nome: "Delegacia Especializada de Atendimento à Mulher (DEAM)", endereco: "Rua Rio Grande do Sul, 661 - Barro Preto, BH", telefone: "(31) 3330-5752" },
                    { tipo: "Condução / Plantão 24h (Adolescente)", nome: "DOPCAD / CIA-BH", endereco: "Av. Afonso Pena, 2.300 - Funcionários, BH", telefone: "(31) 3277-4689" }
                ],
                contatos: [
                    { setor: "SOU / Sala de Operações 22º BPM", telefone: "(31) 2123-1800" },
                    { setor: "22º BPM (Administração)", telefone: "(31) 3284-8445" },
                    { setor: "124ª Cia PM (Santa Lúcia)", telefone: "(31) 2123-1809" },
                    { setor: "125ª Cia PM (Grajaú / Prado)", telefone: "(31) 3371-4488" },
                    { setor: "127ª Cia PM (Serra)", telefone: "(31) 3282-7393" },
                    { setor: "128ª Cia PM (Alto Vera Cruz)", telefone: "(31) 2123-1814" }
                ]
            },
            {
                nome: "34º BPM",
                cidade: "Belo Horizonte",
                regiao: "1ª RPM • Noroeste / Pampulha",
                rede_radio: "REDE: 1ª RPM / 34º BPM B",
                endereco_sede: "Avenida Américo Vespúcio, 2391 - Caiçaras, Belo Horizonte - MG",
                telefone_sou: "(31) 2123-1300 / (31) 2123-1325",
                companhias: [
                    {
                        nome: "8ª Cia PM",
                        setor: "Alípio de Melo / Castelo / Serrano / Glória / Pindorama",
                        endereco: "Rua Leonil Prata, 221 - Alípio de Melo, Belo Horizonte - MG",
                        telefone: "(31) 3476-4669",
                        bairros: ["Glória", "Pindorama", "Alípio de Melo", "São José", "São Salvador", "Castelo", "Serrano", "Tijuca", "Sarandi"],
                        vias: ["Av. Abílio Machado", "Av. Pres. Tancredo Neves", "Av. dos Engenheiros", "Av. Miguel Perrela", "Av. Heráclito Mourão de Miranda"]
                    },
                    {
                        nome: "9ª Cia PM",
                        setor: "Padre Eustáquio / Caiçaras / Coração Eucarístico / Carlos Prates",
                        endereco: "Avenida Tereza Cristina, 3230 - Padre Eustáquio, Belo Horizonte - MG",
                        telefone: "(31) 3477-6164 / (31) 3036-1200",
                        bairros: ["Carlos Prates", "Coração Eucarístico", "Caiçaras", "Padre Eustáquio", "João Pinheiro", "Jardim Montanhês", "Praça São Vicente", "Praça Geraldo Torres", "Três Pontas", "Dom Cabral"],
                        vias: ["Rua Padre Eustáquio", "Rua Pará de Minas", "Av. Dom José Gaspar", "Av. Eliseu Resende (Via Expressa)", "Av. Tereza Cristina", "Anel Rodoviário Celso Mello Azevedo"]
                    },
                    {
                        nome: "17ª Cia PM",
                        setor: "Ouro Preto / Pampulha / São Luiz / Bandeirantes / Mineirão",
                        endereco: "Rua Jordânia, 313 - Ouro Preto, Belo Horizonte - MG",
                        telefone: "(31) 3428-4628 / (31) 3498-4628",
                        bairros: ["Santa Terezinha", "Ouro Preto", "Bandeirantes", "São Luiz", "Julita Nogueira Soares", "Conceição do Mato Dentro", "Confisco", "Paquetá", "Jardim Alvorada", "São Francisco", "Mineirão", "Parque Ecológico", "Aeroporto", "Engenho Nogueira", "Braúnas", "Garças", "Trevo"],
                        vias: ["Av. Fleming", "Av. Otacílio Negrão de Lima", "Av. Coronel José Dias Bicalho", "Av. Antônio Abrahão Caram"]
                    },
                    {
                        nome: "21ª Cia PM",
                        setor: "Caiçaras / Lagoinha / Aparecida / Ermelinda / PPL",
                        endereco: "Avenida Américo Vespúcio, 2391 - Caiçaras, Belo Horizonte - MG",
                        telefone: "(31) 2411-3575 / (31) 3411-3575",
                        bairros: ["Pedreira Prado Lopes (PPL)", "Ermelinda", "Aparecida", "Lagoinha", "Pinheiros", "Sumaré", "Sunare", "Santo André", "Bonfim", "Bom Jesus", "Pedro II", "Nova Esperança", "São Cristóvão", "Indaiá"],
                        vias: ["Av. Pres. Carlos Luz (Catalão)", "Av. Dom Pedro II", "Av. Américo Vespúcio", "Av. Pres. Antônio Carlos"]
                    },
                    {
                        nome: "2ª Cia Tático Móvel",
                        setor: "Recobrimento / Noroeste & Pampulha",
                        endereco: "Avenida Américo Vespúcio, 2391 - Caiçaras, Belo Horizonte - MG",
                        telefone: "(31) 2123-1326 / (31) 2123-1327",
                        bairros: ["Caiçaras", "Toda área do 34º BPM", "Orla da Pampulha", "Complexo da Lagoinha"],
                        vias: ["Anel Rodoviário", "Av. Pres. Antônio Carlos", "Av. Pres. Carlos Luz", "Via Expressa"]
                    }
                ],
                apoio_abastecimento: [
                    { nome: "Abastecimento na Sede • 34º BPM", endereco: "Av. Américo Vespúcio, 2391 - Caiçaras, BH", maps_url: "https://www.google.com/maps/search/?api=1&query=Avenida+Americo+Vespucio+2391+Caicaras+Belo+Horizonte+MG" },
                    { nome: "BSC Móvel 8ª Cia (Alípio de Melo / Castelo / Santa Terezinha)", endereco: "Av. Abílio Machado / Av. Miguel Perrela / Av. dos Engenheiros", maps_url: "https://www.google.com/maps/search/?api=1&query=Avenida+Abilio+Machado+Alipio+de+Melo+Belo+Horizonte+MG" },
                    { nome: "BSC Móvel 9ª Cia (Padre Eustáquio / Coração Eucarístico)", endereco: "Praça Padre Eustáquio / PUC Minas (Av. Dom José Gaspar)", maps_url: "https://www.google.com/maps/search/?api=1&query=Praca+Padre+Eustaquio+Belo+Horizonte+MG" },
                    { nome: "BSC Móvel 17ª Cia (Ouro Preto / Pampulha)", endereco: "Av. Fleming (Ouro Preto) / Av. Cel. José Dias Bicalho (Praça Dino Barbieri)", maps_url: "https://www.google.com/maps/search/?api=1&query=Avenida+Fleming+Ouro+Preto+Belo+Horizonte+MG" },
                    { nome: "BSC Móvel 21ª Cia (Caiçara / Pedro II)", endereco: "Av. Pres. Carlos Luz (Shopping Del Rey) / Praça da Febem", maps_url: "https://www.google.com/maps/search/?api=1&query=Shopping+Del+Rey+Avenida+Presidente+Carlos+Luz+Belo+Horizonte+MG" }
                ],
                divisas: "5º BPM (Sul • Gameleira / Via Expressa) • 1º BPM (Sudeste • Contorno / Lagoinha) • 16º BPM (Leste • Av. Antônio Carlos) • 13º BPM (Nordeste • Planalto / Pampulha) • 49º BPM (Norte • Braúnas / Garças) • 18º BPM (Noroeste Contagem • Confisco / Sarandi) • 39º BPM (Sudoeste Contagem • Industrial)",
                saude_delegacias: [
                    { tipo: "Plantão 24h PCMG", nome: "DEPLAN 4 (CEFLAN IV) & Delegacia Regional Noroeste", endereco: "Av. João XXIII, 287 - Alípio de Melo, Belo Horizonte - MG", telefone: "(31) 3479-5300" },
                    { tipo: "Delegacia Distrital", nome: "Delegacia de Polícia Civil da Pampulha", endereco: "Av. Otacílio Negrão de Lima, 640 - Pampulha, Belo Horizonte - MG", telefone: "Horário Comercial (8h30–18h)" },
                    { tipo: "Delegacia Distrital", nome: "3ª Delegacia de Polícia Civil (Noroeste / Ouro Preto)", endereco: "Rua Jordânia, 313 - Ouro Preto, Belo Horizonte - MG", telefone: "Horário Comercial (8h30–18h)" },
                    { tipo: "Delegacia Regional", nome: "Delegacia Regional de Venda Nova (Nova Sede São Luiz)", endereco: "Av. Expedicionário Benvindo Belém de Lima, 104 - São Luiz, BH", telefone: "Horário Comercial (8h30–18h)" },
                    { tipo: "Saúde / Urgência", nome: "UPA Pampulha & Hospital Municipal Odilon Behrens", endereco: "Av. Santa Rosa, 120 - São Luiz / Rua Formiga, 50 - São Cristóvão", telefone: "192" }
                ],
                contatos: [
                    { setor: "34º BPM — Recepção Geral", telefone: "(31) 2123-1300" },
                    { setor: "SOU (Sala de Operações da Unidade)", telefone: "(31) 2123-1325" },
                    { setor: "SOU — Fax", telefone: "(31) 2123-1310" },
                    { setor: "Gabinete do Comandante (Gab Cmt)", telefone: "(31) 2123-1320" },
                    { setor: "Subcomandante (EM / SubCmt)", telefone: "(31) 2123-1321" },
                    { setor: "P/1 — NJD (Chefia)", telefone: "(31) 2123-1301" },
                    { setor: "P/1 — NJD Auxiliar", telefone: "(31) 2123-1311" },
                    { setor: "P/1 — Ajudância, Ensino e Treinamento", telefone: "(31) 2123-1331" },
                    { setor: "P/1 — CEDMU", telefone: "(31) 2123-1324" },
                    { setor: "P/1 — Análise de Processo", telefone: "(31) 2123-1336" },
                    { setor: "P/2 — Inteligência", telefone: "(31) 2123-1302" },
                    { setor: "P/2 — Auxiliar", telefone: "(31) 2123-1312" },
                    { setor: "P/3 — Operações", telefone: "(31) 2123-1303" },
                    { setor: "P/3 — Auxiliar", telefone: "(31) 2123-1313" },
                    { setor: "P/4 / SADM (Logística e Administração)", telefone: "(31) 2123-1304" },
                    { setor: "SOFI — Orçamento e Finanças", telefone: "(31) 2123-1314" },
                    { setor: "P/5 — Comunicação Organizacional", telefone: "(31) 2123-1305" },
                    { setor: "P/5 — Auxiliar", telefone: "(31) 2123-1315" },
                    { setor: "Almoxarifado", telefone: "(31) 2123-1306" },
                    { setor: "Almoxarifado — Auxiliar", telefone: "(31) 2123-1316" },
                    { setor: "Seção de Manutenção e Transportes (S Mnt Trnp)", telefone: "(31) 2123-1307" },
                    { setor: "Transportes — POC", telefone: "(31) 2123-1317" },
                    { setor: "SAT", telefone: "(31) 2123-1309" },
                    { setor: "SECT (Seção Técnica)", telefone: "(31) 2123-1322" },
                    { setor: "SECT — Auxiliar", telefone: "(31) 2123-1323" },
                    { setor: "SECT — Fechamento de Pasta Funcional", telefone: "(31) 2123-1319" },
                    { setor: "PCS — Arquivo", telefone: "(31) 2123-1330" },
                    { setor: "PCS — Informática / TIC", telefone: "(31) 2123-1332" },
                    { setor: "REDS — 34º BPM", telefone: "(31) 2123-1344" },
                    { setor: "Olho Vivo 34º BPM — Linhas 1 a 4", telefone: "(31) 2123-1337 / 1338 / 1339 / 1341" },
                    { setor: "Manutenção Olho Vivo", telefone: "(31) 2123-1342" },
                    { setor: "2ª Cia Tático Móvel (Sede / Intendências / Guarda)", telefone: "(31) 2123-1326 / 1327 / 1340 / 1328 / 1329" },
                    { setor: "8ª Cia PM / 3º Pel (Alípio de Melo)", telefone: "(31) 3476-4669" },
                    { setor: "9ª Cia PM (Padre Eustáquio / 3º Pel / Ramais)", telefone: "(31) 3477-6164 / (31) 3036-1200..1210" },
                    { setor: "17ª Cia PM (Ouro Preto) / 23ª AISP", telefone: "(31) 3428-4628 / (31) 3498-4628" },
                    { setor: "21ª Cia PM / 3º Pel (Caiçaras)", telefone: "(31) 2411-3575 / (31) 3411-3575" },
                    { setor: "DEPLAN 4 (CEFLAN IV) — Plantão 24h", telefone: "(31) 3479-5300" }
                ]
            },
            {
                nome: "1º BPM",
                cidade: "Belo Horizonte",
                regiao: "1ª RPM • Região Central",
                rede_radio: "REDE: 1ª RPM / 1º BPM",
                endereco_sede: "Praça Marechal Floriano Peixoto, s/n - Santa Efigênia, Belo Horizonte - MG • CEP 30150-360",
                telefone_sou: "(31) 3307-0312 / (31) 3307-0319",
                companhias: [
                    {
                        nome: "1ª Cia Tático Móvel",
                        setor: "Recobrimento • Área do 1º BPM",
                        endereco: "Praça Marechal Floriano Peixoto, s/n - Santa Efigênia (Quartel do 1º BPM)",
                        telefone: "(31) 3307-0317 / (31) 3307-0335",
                        bairros: ["Hipercentro", "Área Hospitalar", "Toda área do 1º BPM"],
                        vias: ["Av. do Contorno", "Av. Afonso Pena", "Av. Amazonas"]
                    },
                    {
                        nome: "3ª Cia PM",
                        setor: "Área Hospitalar / Funcionários / Floresta / Eixo Leste Central",
                        endereco: "Praça Marechal Floriano Peixoto, s/n - Santa Efigênia (ref. Rua dos Timbiras, 536 - Funcionários)",
                        telefone: "(31) 3307-0364 / (31) 3222-6962",
                        bairros: ["Área Hospitalar", "Funcionários", "Floresta", "Santa Efigênia", "Centro (setor leste)"],
                        vias: ["Av. Brasil", "Av. Francisco Sales", "Av. Carandaí", "Av. Bernardo Monteiro", "Av. Prof. Alfredo Balena"]
                    },
                    {
                        nome: "4ª Cia PM",
                        setor: "Savassi / Boa Viagem / Lourdes / Circuito Liberdade",
                        endereco: "Rua da Bahia, 1.201 - Centro, Belo Horizonte - MG",
                        telefone: "(31) 3214-3451 / (31) 3214-3452 / (31) 3226-6613",
                        bairros: ["Savassi", "Boa Viagem", "Lourdes", "Centro (setor sul)", "Funcionários (setor oeste/sul)"],
                        vias: ["Av. Afonso Pena", "Av. Álvares Cabral", "Av. João Pinheiro", "Av. Cristóvão Colombo", "Av. Getúlio Vargas", "Av. Bias Fortes"]
                    },
                    {
                        nome: "5ª Cia PM",
                        setor: "Barro Preto / Assembleia / Santo Agostinho",
                        endereco: "Rua dos Guajajaras, 1.353 - Santo Agostinho, Belo Horizonte - MG",
                        telefone: "(31) 3271-5023 / (31) 3295-6080",
                        bairros: ["Barro Preto", "Santo Agostinho", "Assembleia", "Lourdes (setor oeste)", "Centro (setor oeste)"],
                        vias: ["Av. Augusto de Lima", "Av. Barbacena", "Av. Amazonas", "Av. Álvares Cabral", "Av. Olegário Maciel", "Av. do Contorno"]
                    },
                    {
                        nome: "6ª Cia PM",
                        setor: "Hipercentro / Terminal Rodoviário / Praça Sete / Mercado Central",
                        endereco: "Rua dos Carijós, 758 - Centro, Belo Horizonte - MG",
                        telefone: "(31) 3201-8988 / (31) 3271-8166",
                        bairros: ["Centro", "Hipercentro", "Terminal Rodoviário", "Praça Sete", "Mercado Central"],
                        vias: ["Av. Afonso Pena", "Av. Amazonas", "Av. Paraná", "Av. Santos Dumont", "Av. Oiapoque", "Av. Tereza Cristina"]
                    }
                ],
                apoio_abastecimento: [
                    { nome: "1º Batalhão de Bombeiros — Abastecimento", endereco: "Rua Piauí, 1815 - Funcionários, Belo Horizonte - MG • CEP 30150-321", maps_url: "https://www.google.com/maps/search/?api=1&query=Rua+Piaui+1815+Funcionarios+Belo+Horizonte+MG" },
                    { nome: "BSCs 1º BPM (Área Hospitalar, Savassi, Lourdes, Assembleia, Barro Preto, Rodoviária, Praça Sete, Mercado Central)", endereco: "Pontos estratégicos no perímetro da Av. do Contorno, BH", maps_url: "https://www.google.com/maps/search/?api=1&query=Praca+Sete+de+Setembro+Belo+Horizonte+MG" }
                ],
                divisas: "5º BPM (Oeste/Sudoeste) • 16º BPM (Nordeste/Leste) • 22º BPM (Sul/Sudeste) • 34º BPM (Noroeste)",
                saude_delegacias: [
                    { tipo: "DEPLAN 2 (CEFLAN 2)", nome: "Central de Flagrantes 2", endereco: "Rua Conselheiro Rocha, 321 - Floresta, BH", telefone: "(31) 3214-1931" },
                    { tipo: "DEAM (Plantão 24h)", nome: "Delegacia de Atendimento à Mulher", endereco: "Av. Barbacena, 288 - Barro Preto, BH", telefone: "(31) 3330-5752" },
                    { tipo: "DOPCAD / CIA-BH", nome: "Adolescente Infrator", endereco: "Av. Afonso Pena, 2.300 - Funcionários, BH", telefone: "(31) 3277-4689" },
                    { tipo: "Trauma 24h", nome: "Hospital João XXIII (HPS)", endereco: "Av. Prof. Alfredo Balena, 400 - Santa Efigênia", telefone: "(31) 3239-9300" },
                    { tipo: "Militar 24h", nome: "Hospital da Polícia Militar (HPM)", endereco: "Av. do Contorno, 2.787 - Santa Efigênia", telefone: "(31) 3071-5200" }
                ],
                contatos: [
                    { setor: "1º BPM — Sede / Recepção", telefone: "(31) 3307-0312" },
                    { setor: "1º BPM — Sede (Linha 2)", telefone: "(31) 3307-0319" },
                    { setor: "1ª Cia Tático Móvel", telefone: "(31) 3307-0317" },
                    { setor: "1ª Cia Tático Móvel (Linha 2)", telefone: "(31) 3307-0335" },
                    { setor: "3ª Cia PM (Área Hospitalar)", telefone: "(31) 3307-0364" },
                    { setor: "3ª Cia PM (Linha 2)", telefone: "(31) 3222-6962" },
                    { setor: "4ª Cia PM (Savassi / Lourdes)", telefone: "(31) 3214-3451" },
                    { setor: "4ª Cia PM (Linha 2)", telefone: "(31) 3214-3452" },
                    { setor: "4ª Cia PM (Linha 3)", telefone: "(31) 3226-6613" },
                    { setor: "5ª Cia PM (Barro Preto / Sto. Agostinho)", telefone: "(31) 3271-5023" },
                    { setor: "5ª Cia PM (Linha 2)", telefone: "(31) 3295-6080" },
                    { setor: "6ª Cia PM (Hipercentro)", telefone: "(31) 3201-8988" },
                    { setor: "6ª Cia PM (Linha 2)", telefone: "(31) 3271-8166" },
                    { setor: "DEPLAN 2 — Central de Flagrantes 2", telefone: "(31) 3214-1931" },
                    { setor: "DEAM — Plantão 24h", telefone: "(31) 3330-5752" },
                    { setor: "DOPCAD / CIA-BH", telefone: "(31) 3277-4689" },
                    { setor: "1º Batalhão de Bombeiros — Abastecimento", telefone: "(31) 3289-8069" },
                    { setor: "Hospital João XXIII (HPS)", telefone: "(31) 3239-9300" },
                    { setor: "Hospital da Polícia Militar (HPM)", telefone: "(31) 3071-5200" },
                    { setor: "Pronto-Socorro Mater Dei Contorno", telefone: "(31) 3339-9000" },
                    { setor: "Hospital Felício Rocho", telefone: "(31) 3514-7000" },
                    { setor: "UPA Centro-Sul", telefone: "(31) 3277-7700" }
                ]
            },
            {
                nome: "5º BPM",
                cidade: "Belo Horizonte",
                regiao: "1ª RPM • Região Oeste",
                rede_radio: "REDE: 1ª RPM / 5º BPM A",
                endereco_sede: "Avenida Amazonas, 6455 - Gameleira, Belo Horizonte - MG • CEP 30510-000",
                telefone_sou: "(31) 2123-1165 / (31) 2123-1167 / (31) 2123-1173",
                companhias: [
                    {
                        nome: "10ª Cia PM",
                        setor: "Palmeiras / Betânia / Gameleira / Cabana / Salgado Filho",
                        endereco: "Av. Raul Mourão Guimarães, 206 / Av. Dom João VI, 1010 - Palmeiras, Belo Horizonte - MG",
                        telefone: "(31) 3374-1090",
                        bairros: ["Cabana", "Cabana do Pai Tomás", "Betânia", "Califórnia", "Gameleira", "Nova Gameleira", "Palmeiras", "Salgado Filho", "Camargos", "Cinquentenário", "Vista Alegre", "Madre Gertrudes", "Vila Oeste", "Conjunto Pongelupe"],
                        vias: ["Av. Amazonas", "Av. Eliseu Resende (Via Expressa)", "Av. Tereza Cristina", "Anel Rodoviário Celso Mello Azevedo", "Av. Úrsula Paulino", "Av. Dom João VI", "Av. Engenheiro Carlos Goulart"]
                    },
                    {
                        nome: "126ª Cia PM",
                        setor: "Estoril / Buritis / Havaí / Olhos d'Água / Ventosa",
                        endereco: "Rua José Laporte Neto, 237 - Estoril, Belo Horizonte - MG • CEP 30494-210",
                        telefone: "(31) 3378-1332",
                        bairros: ["Estoril", "Buritis", "Buritis A", "Buritis B", "Havaí", "Estrela Dalva", "Olhos d'Água", "Pilar", "Salgado Filho", "Ventosa", "Jardim América A", "Jardim América B"],
                        vias: ["Av. Professor Mário Werneck", "Av. Deputado Cristovam Chiaradia", "Av. Raja Gabaglia", "Av. Engenheiro Carlos Goulart"]
                    },
                    {
                        nome: "7ª Cia Tático Móvel",
                        setor: "Recobrimento • Área do 5º BPM",
                        endereco: "Avenida Amazonas, 6455 - Gameleira, Belo Horizonte - MG",
                        telefone: "(31) 2123-1186 / (31) 2123-1181 / (31) 2123-1185",
                        bairros: ["Gameleira", "Toda área do 5º BPM", "Corredores Oeste / Anel Rodoviário"],
                        vias: ["Av. Amazonas", "Via Expressa", "Anel Rodoviário", "Av. Tereza Cristina"]
                    }
                ],
                apoio_abastecimento: [
                    { nome: "Abastecimento na Sede • 5º BPM (Gameleira)", endereco: "Av. Amazonas, 6455 - Gameleira, Belo Horizonte - MG", maps_url: "https://www.google.com/maps/search/?api=1&query=Avenida+Amazonas+6455+Gameleira+Belo+Horizonte+MG" },
                    { nome: "BSC Móvel • Nova Suíça", endereco: "Rua Campos Sales, 664-720 - Nova Suíça, Belo Horizonte - MG", maps_url: "https://www.google.com/maps/search/?api=1&query=Rua+Campos+Sales+664+Nova+Suica+Belo+Horizonte+MG" }
                ],
                divisas: "22º BPM (Leste/Sudeste • Prado / Raja Gabaglia) • 34º BPM (Norte • Via Expressa / Anel) • 41º BPM (Sul/Barreiro • Olhos d'Água / Palmeiras) • 39º BPM (Oeste Contagem • Camargos / Vila Oeste)",
                saude_delegacias: [
                    { tipo: "DEPLAN 3 • Flagrantes", nome: "Delegacia Regional de Polícia Civil — Barreiro", endereco: "Av. Sinfrônio Brochado, 940 - Barreiro, Belo Horizonte - MG • CEP 30640-000", telefone: "(31) 3389-4200" },
                    { tipo: "Saúde / UPA", nome: "UPA Oeste", endereco: "Av. Barão Homem de Melo, 1710 - Jardim América, BH", telefone: "192" },
                    { tipo: "Trauma Referência", nome: "Hospital João XXIII / Hospital Madre Teresa", endereco: "Av. Prof. Alfredo Balena, 400 / Av. Raja Gabaglia, 1002", telefone: "192" }
                ],
                contatos: [
                    { setor: "5º BPM — Sede / P/5 (Linha Principal)", telefone: "(31) 2123-1165" },
                    { setor: "5º BPM — Sede / Central (Linha 2)", telefone: "(31) 2123-1173" },
                    { setor: "SOU (Sala de Operações da Unidade)", telefone: "(31) 2123-1167" },
                    { setor: "Gabinete do Comandante (GAB CMT)", telefone: "(31) 2123-1171" },
                    { setor: "SADM / EM — Administração (Ramal 1)", telefone: "(31) 2123-1161" },
                    { setor: "SADM / EM — Administração (Ramal 2)", telefone: "(31) 2123-1188" },
                    { setor: "P/2 — Inteligência", telefone: "(31) 2123-1162" },
                    { setor: "P/2 — Plantão", telefone: "(31) 2123-1169" },
                    { setor: "P/3 — Operações", telefone: "(31) 2123-1163" },
                    { setor: "NJD — Cartório", telefone: "(31) 2123-1175" },
                    { setor: "NJD — Justiça e Disciplina", telefone: "(31) 2123-1187" },
                    { setor: "Almoxarifado — SAT", telefone: "(31) 2123-1177" },
                    { setor: "Almoxarifado — Informática", telefone: "(31) 2123-1176" },
                    { setor: "Vídeo Monitoramento (7ª Cia TM)", telefone: "(31) 2123-1168" },
                    { setor: "7ª Cia Tático Móvel (Principal)", telefone: "(31) 2123-1186" },
                    { setor: "7ª Cia TM — Ramal 2", telefone: "(31) 2123-1181" },
                    { setor: "7ª Cia TM — Sentinela", telefone: "(31) 2123-1185" },
                    { setor: "10ª Cia PM (Palmeiras / Betânia)", telefone: "(31) 3374-1090" },
                    { setor: "126ª Cia PM (Estoril / Buritis)", telefone: "(31) 3378-1332" },
                    { setor: "DEPLAN 3 — Delegacia Regional Barreiro", telefone: "(31) 3389-4200" }
                ]
            },
            {
                nome: "16º BPM", isSummaryOnly: true, cidade: "Belo Horizonte", regiao: "1ª RPM • Capital", rede_radio: "REDE: 1ª RPM / 16º BPM A",
                endereco_sede: "Rua Tenente Vitorino, 71 - Santa Tereza, Belo Horizonte/MG", telefone_sou: "COPOM 190 / 1ª RPM",
                companhias: [{ nome: "Área Leste / 16º BPM", setor: "Santa Tereza / Horto / Sagrada Família / Independência", endereco: "Rua Tenente Vitorino, 71 - Santa Tereza", telefone: "190", bairros: ["Santa Tereza", "Horto", "Horto Florestal", "Sagrada Família", "Cidade Nova", "Silveira", "Nova Floresta", "União", "Bairro da Graça", "Colégio Batista", "Renascença", "São Geraldo", "Boa Vista", "Casa Branca", "Santa Inês"], vias: ["Av. dos Andradas", "Av. Silviano Brandão", "Av. José Cândido da Silveira", "Av. Cristiano Machado"] }],
                apoio_abastecimento: [{ nome: "Sede 16º BPM", endereco: "Rua Tenente Vitorino, 71 - Santa Tereza, BH", maps_url: "https://www.google.com/maps/search/?api=1&query=Rua+Tenente+Vitorino+71+Santa+Tereza+BH" }],
                divisas: "1º BPM (Centro) • 22º BPM (Centro-Sul) • 13º BPM (Norte) • 61º BPM (Sabará)",
                saude_delegacias: [
                    { tipo: "Condução / Plantão 24h (Todas as Cias — 16º BPM)", nome: "DEPLAN 1 (CEFLAN I) — Floresta", endereco: "Rua Pouso Alegre, 417 - Floresta, BH", telefone: "(31) 3429-9300" },
                    { tipo: "Condução / Plantão 24h (DEAM — Mulher)", nome: "Delegacia Especializada de Atendimento à Mulher (DEAM)", endereco: "Rua Rio Grande do Sul, 661 - Barro Preto, BH", telefone: "(31) 3330-5752" },
                    { tipo: "Saúde / UPA", nome: "UPA Leste", endereco: "Av. dos Andradas, 7180 - Vera Cruz", telefone: "192" }
                ],
                contatos: [{ setor: "COPOM / 16º BPM", telefone: "190" }]
            },
            {
                nome: "41º BPM",
                cidade: "Belo Horizonte",
                regiao: "1ª RPM • Regional Barreiro",
                rede_radio: "REDE: 1ª RPM / 41º BPM",
                endereco_sede: "Avenida Afonso Vaz de Melo, 650 - Barreiro, Belo Horizonte - MG • CEP 30640-070",
                telefone_sou: "(31) 3307-0870 / (31) 3307-0880 / (31) 3307-0878",
                companhias: [
                    {
                        nome: "11ª Cia PM",
                        setor: "Teixeira Dias / Diamante / Cardoso / Barreiro / Via do Minério",
                        endereco: "Rua Joaquim Anacleto da Conceição, 23 - Teixeira Dias, Belo Horizonte - MG",
                        telefone: "(31) 3036-1254 / (31) 3371-1045",
                        bairros: ["Cardoso", "Diamante", "Vila Cemig", "Bairro das Indústrias", "Barreiro", "Olaria", "Marieta I", "Bonsucesso", "Araguaia", "Flávio de Oliveira", "Alta Tensão", "Santa Margarida", "Átila de Paiva", "Flávio Marques Lisboa", "Teixeira Dias", "Milionários", "Novo das Indústrias", "Santa Helena", "Miramar"],
                        vias: ["Av. Afonso Vaz de Melo", "Av. Sinfrônio Brochado", "Av. Visconde de Ibituruna", "Av. Olinto Meireles", "Av. Tereza Cristina", "Av. Waldyr Soeiro Emrich", "Av. Dep. Álvaro Antônio (Via do Minério)", "Av. Joaquim de Oliveira"]
                    },
                    {
                        nome: "12ª Cia PM",
                        setor: "Vale do Jatobá / Tirol / Lindéia / Petrópolis / Independência",
                        endereco: "Avenida Senador Levindo Coelho, 2136 - Vale do Jatobá, Belo Horizonte - MG",
                        telefone: "(31) 3385-5139",
                        bairros: ["Vila Pinho", "Vale do Jatobá", "Tirol", "Lindéia", "Independência", "Itaipu", "Vila Batik", "Conjunto Jatobá", "CDI Jatobá", "João Paulo II", "Mangueiras", "Ernesto Nascimento", "Petrópolis", "Santa Cecília", "Jardim do Vale", "Jatobá", "Regina", "Marilândia"],
                        vias: ["Av. Senador Levindo Coelho", "Av. Djalma Vieira Cristo", "Av. Menelick de Carvalho"]
                    },
                    {
                        nome: "96ª Cia Tático Móvel",
                        setor: "Recobrimento • Eixo Regina e Lindéia",
                        endereco: "Rua Geraldo Starling, 199 - Regina (ref. Sede Av. Afonso Vaz de Melo, 650 - Barreiro)",
                        telefone: "(31) 3307-0867 / (31) 3307-0878",
                        bairros: ["Regina", "Lindéia", "Toda área do 41º BPM"],
                        vias: ["Av. Afonso Vaz de Melo", "Av. Djalma Vieira Cristo", "Av. Olinto Meireles"]
                    }
                ],
                apoio_abastecimento: [
                    { nome: "Sede 41º BPM (Abastecimento / Referência)", endereco: "Av. Afonso Vaz de Melo, 650 - Barreiro, Belo Horizonte - MG • CEP 30640-070", maps_url: "https://maps.app.goo.gl/SwdtwB7PK8jaREov6" },
                    { nome: "BSCs Móveis 41º BPM (Estação Barreiro, Praça Cristo Redentor, Estação Diamante, Via do Minério, Vale do Jatobá, Lindéia)", endereco: "Pontos estratégicos da Regional Barreiro, BH", maps_url: "https://www.google.com/maps/search/?api=1&query=Estacao+BHBus+Barreiro+Belo+Horizonte+MG" }
                ],
                divisas: "5º BPM (Norte/Nordeste) • 22º BPM (Leste) • 39º BPM (Contagem) • 48º BPM (Ibirité/Brumadinho) • 1ª Cia PM Ind (Nova Lima)",
                saude_delegacias: [
                    { tipo: "DEPLAN 3 • Flagrantes", nome: "Delegacia Regional de Polícia Civil — Barreiro", endereco: "Av. Sinfrônio Brochado, 940 - Barreiro, BH", telefone: "(31) 3389-4200" },
                    { tipo: "Saúde / UPA", nome: "UPA Barreiro / Hospital Metropolitano", endereco: "Av. Sinfrônio Brochado, 1170 - Barreiro", telefone: "192" }
                ],
                contatos: [
                    { setor: "41º BPM — Sede (Linha Principal)", telefone: "(31) 3307-0870" },
                    { setor: "41º BPM — Sede / P/5 (Linha 2)", telefone: "(31) 3307-0880" },
                    { setor: "Gabinete do Comandante (GAB CMT)", telefone: "(31) 3307-0851" },
                    { setor: "PCS — Recepção", telefone: "(31) 3307-0850" },
                    { setor: "11ª Cia PM (Teixeira Dias)", telefone: "(31) 3036-1254" },
                    { setor: "11ª Cia PM / SOF", telefone: "(31) 3371-1045" },
                    { setor: "12ª Cia PM (Vale do Jatobá)", telefone: "(31) 3385-5139" },
                    { setor: "96ª Cia Tático Móvel", telefone: "(31) 3307-0867" },
                    { setor: "96ª Cia TM — SOU", telefone: "(31) 3307-0878" },
                    { setor: "96ª Cia TM — Sala de Audiências", telefone: "(31) 3307-0877" },
                    { setor: "96ª Cia TM — Guarda da Unidade", telefone: "(31) 3307-0869" },
                    { setor: "Almoxarifado — Estoque", telefone: "(31) 3307-0858" },
                    { setor: "EM — Gabinete SCMT", telefone: "(31) 3307-0874" },
                    { setor: "NJD — Justiça e Disciplina", telefone: "(31) 3307-0883" },
                    { setor: "NJD — Cartório do 41º BPM", telefone: "(31) 3307-0886" },
                    { setor: "P/2 — Chefe", telefone: "(31) 3307-0852" },
                    { setor: "P/2 — Analista", telefone: "(31) 3307-0862" },
                    { setor: "P/2 — Central de Inteligência", telefone: "(31) 3307-0868" },
                    { setor: "P/3 — Operações", telefone: "(31) 3307-0864" },
                    { setor: "P/3 — Geoprocessamento", telefone: "(31) 3307-0881" },
                    { setor: "SADM — RH Protocolo", telefone: "(31) 3307-0860" },
                    { setor: "SADM — RH", telefone: "(31) 3307-0861" },
                    { setor: "SADM — Informática", telefone: "(31) 3307-0876" },
                    { setor: "SAT", telefone: "(31) 3307-0888" },
                    { setor: "DEPLAN 3 — Delegacia Regional Barreiro", telefone: "(31) 3389-4200" }
                ]
            },
            {
                nome: "13º BPM", isSummaryOnly: true, cidade: "Belo Horizonte", regiao: "1ª RPM • Capital", rede_radio: "REDE: 1ª RPM / 13º BPM",
                endereco_sede: "Avenida Dr. Cristiano Guimarães, 2300 - Planalto, Belo Horizonte/MG", telefone_sou: "COPOM 190 / 1ª RPM",
                companhias: [{ nome: "Área Norte / Planalto", setor: "Planalto / Guarani / Tupi / Floramar", endereco: "Av. Dr. Cristiano Guimarães, 2300 - Planalto", telefone: "190", bairros: ["Planalto", "Guarani", "Tupi", "Aarão Reis", "Floramar", "Heliópolis", "Jaqueline", "Jardim Guanabara", "Providência", "São Bernardo", "Vila Clóris"], vias: ["Av. Cristiano Machado", "Av. Pedro I", "Av. Saramenha", "MG-020"] }],
                apoio_abastecimento: [{ nome: "Sede 13º BPM", endereco: "Av. Dr. Cristiano Guimarães, 2300 - Planalto, BH", maps_url: "https://www.google.com/maps/search/?api=1&query=Avenida+Cristiano+Guimaraes+2300+Planalto+BH" }],
                divisas: "16º BPM (Leste) • 34º BPM (Pampulha) • 49º BPM (Venda Nova) • 35º BPM (Santa Luzia)",
                saude_delegacias: [
                    { tipo: "Condução / Plantão 24h (CEFLAN I)", nome: "DEPLAN 1 (CEFLAN I) — Floresta", endereco: "Rua Pouso Alegre, 417 - Floresta, BH", telefone: "(31) 3429-9300" },
                    { tipo: "Delegacia Física (Expediente — Não recebe flagrante 24h)", nome: "4ª Delegacia de Polícia Civil de Venda Nova", endereco: "Av. Joaquim Clemente, 478 - Floramar, BH", telefone: "(31) 3257-7116" },
                    { tipo: "Saúde / Hospital", nome: "Hospital Risoleta Tolentino Neves", endereco: "Rua das Gabirobas, 1 - Vila Clóris, BH", telefone: "(31) 3459-3200" }
                ],
                contatos: [{ setor: "COPOM / 13º BPM", telefone: "190" }]
            },
            {
                nome: "49º BPM",
                cidade: "Belo Horizonte",
                regiao: "1ª RPM • Venda Nova e Pampulha",
                rede_radio: "REDE: 1ª RPM / 49º BPM",
                endereco_sede: "Avenida Érico Veríssimo, 561 - São João Batista (Venda Nova), Belo Horizonte - MG • CEP 31520-000",
                telefone_sou: "(31) 3408-4867 / (31) 3408-4850 / (31) 3408-4868",
                companhias: [
                    {
                        nome: "14ª Cia PM",
                        setor: "Venda Nova / Vilarinho / Mantiqueira / Serra Verde",
                        endereco: "Avenida Vilarinho, 1551 - Venda Nova, Belo Horizonte - MG • CEP 31610-070",
                        telefone: "(31) 3451-0315",
                        bairros: ["Venda Nova", "Jardim dos Comerciários", "Letícia", "Serra Verde", "Mantiqueira", "Cenáculo"],
                        vias: ["Av. Vilarinho", "Rua Padre Pedro Pinto", "Av. Civilização", "Av. Liège", "Av. Elias Antônio Issa", "Rod. Papa João Paulo II (MG-010)"]
                    },
                    {
                        nome: "15ª Cia PM",
                        setor: "Céu Azul / Enseada das Garças / Santa Terezinha / Copacabana",
                        endereco: "Rua Maria Regina de Jesus, 759 - Enseada das Garças / Céu Azul, Belo Horizonte - MG • CEP 31545-140",
                        telefone: "(31) 3494-3061",
                        bairros: ["Jardim Leblon", "Céu Azul", "Santa Amélia", "Santa Mônica", "Enseada das Garças", "Copacabana"],
                        vias: ["Av. Portugal", "Rua Radialista Romeu Lazaroti", "Rua Antônio José dos Santos", "Av. Heráclito Mourão de Miranda", "Rua Conceição do Mato Dentro", "Av. Otacílio Negrão de Lima"]
                    },
                    {
                        nome: "228ª Cia Tático Móvel",
                        setor: "Recobrimento • São João Batista / Santa Mônica / Dom Pedro I",
                        endereco: "Avenida Érico Veríssimo, 561 - São João Batista, Belo Horizonte - MG • CEP 31520-000",
                        telefone: "(31) 3451-0315 / (31) 3408-4867",
                        bairros: ["São João Batista", "Rio Branco", "Toda área do 49º BPM"],
                        vias: ["Av. Érico Veríssimo", "Av. Dom Pedro I", "Av. Dr. Álvaro Camargos", "Av. João Samaha"]
                    }
                ],
                apoio_abastecimento: [
                    { nome: "Abastecimento Álcool — 13º BPM", endereco: "Av. Dr. Cristiano Guimarães, 2300 - Planalto, Belo Horizonte - MG", maps_url: "https://www.google.com/maps/search/?api=1&query=Avenida+Doutor+Cristiano+Guimaraes+2300+Planalto+Belo+Horizonte+MG" },
                    { nome: "Abastecimento Diesel — GER Santa Luzia (3ª RPM)", endereco: "Av. Frimisa, 1335 - Recanto Flamboyant, Santa Luzia - MG • CEP 33045-205", maps_url: "https://www.google.com/maps/search/?api=1&query=Avenida+Frimisa+1335+Recanto+Flamboyant+Santa+Luzia+MG" }
                ],
                divisas: "13º BPM (Sudeste/Leste) • 34º BPM (Sul) • 18º BPM (Contagem) • 40º BPM (Ribeirão das Neves) • 36º BPM (Vespasiano) • 35º BPM (Santa Luzia)",
                saude_delegacias: [
                    { tipo: "Condução / Plantão 24h (CEFLAN IV)", nome: "DEPLAN 4 — Central de Flagrantes Noroeste / Venda Nova", endereco: "Av. João XXIII, 287 - Alípio de Melo, BH", telefone: "(31) 3479-5300" },
                    { tipo: "Delegacia Física (Expediente — Não recebe flagrante 24h)", nome: "3ª Delegacia Regional de Polícia Civil de Venda Nova (Nova Sede)", endereco: "Av. Expedicionário Benvindo Belém de Lima, 104 - São Luiz (Pampulha), BH • CEP 31310-040", telefone: "197" },
                    { tipo: "Delegacia Física (Expediente — Não recebe flagrante 24h)", nome: "3ª Delegacia de Polícia Civil (Pampulha / Venda Nova)", endereco: "Av. Otacílio Negrão de Lima, 640 - São Luiz, BH", telefone: "(31) 3257-7128" },
                    { tipo: "Delegacia Física (Expediente — Não recebe flagrante 24h)", nome: "4ª Delegacia de Polícia Civil de Venda Nova", endereco: "Av. Joaquim Clemente, 478 - Floramar, BH", telefone: "(31) 3257-7116" },
                    { tipo: "Distrital (8h-18h)", nome: "4ª Delegacia de Polícia Civil de Venda Nova", endereco: "Av. Joaquim Clemente, 478 - Floramar, BH", telefone: "(31) 3257-7116" },
                    { tipo: "Saúde / UPA", nome: "UPA Venda Nova", endereco: "Rua Padre Pedro Pinto, 175 - Venda Nova, BH", telefone: "192" }
                ],
                contatos: [
                    { setor: "49º BPM — Sede / P/5", telefone: "(31) 3408-4867" },
                    { setor: "PABX do 49º BPM", telefone: "(31) 3408-4850" },
                    { setor: "Gabinete — Comandante", telefone: "(31) 3408-4851" },
                    { setor: "Gabinete — Subcomandante", telefone: "(31) 3408-4857" },
                    { setor: "14ª Cia PM / 228ª Cia TM / AISP 9 / Cartório", telefone: "(31) 3451-0315" },
                    { setor: "15ª Cia PM (Céu Azul)", telefone: "(31) 3494-3061" },
                    { setor: "NJD — Justiça e Disciplina", telefone: "(31) 3408-4863" },
                    { setor: "P/2 — Chefe", telefone: "(31) 3408-4861" },
                    { setor: "P/2 — Inteligência", telefone: "(31) 3408-4852" },
                    { setor: "P/2 — Plantão", telefone: "(31) 3408-4860" },
                    { setor: "P/3 — Operações", telefone: "(31) 3408-4874" },
                    { setor: "SADM — AET", telefone: "(31) 3408-4865" },
                    { setor: "SADM — Logística", telefone: "(31) 3408-4858" },
                    { setor: "SADM — Administração", telefone: "(31) 3408-4873" },
                    { setor: "SADM — Fax", telefone: "(31) 3408-4866" },
                    { setor: "SAT", telefone: "(31) 3408-4862" },
                    { setor: "Secretaria", telefone: "(31) 3408-4872" },
                    { setor: "SOU — Videomonitoramento", telefone: "(31) 3408-4868" },
                    { setor: "3ª Delegacia de Polícia Civil (Pampulha)", telefone: "(31) 3257-7128" },
                    { setor: "4ª Delegacia de Polícia Civil de Venda Nova", telefone: "(31) 3257-7116" }
                ]
            },
            {
                nome: "BPRTRAN", isSummaryOnly: true, cidade: "Belo Horizonte", regiao: "1ª RPM • Especializada Trânsito", rede_radio: "REDE: 1ª RPM / BPRTRAN",
                endereco_sede: "Avenida Amazonas, 6227 - Gameleira, Belo Horizonte/MG", telefone_sou: "COPOM 190 / BPTran",
                companhias: [{ nome: "Bat. Polícia de Trânsito (BPRTRAN)", setor: "Corredores Viários / Fiscalização e Sinistros BH", endereco: "Avenida Amazonas, 6227 - Gameleira", telefone: "190", bairros: ["Gameleira", "Centro", "Pampulha", "Barreiro", "Venda Nova", "Cidade Nova", "Savassi"], vias: ["Anel Rodoviário", "Av. Amazonas", "Av. Cristiano Machado", "Av. Antônio Carlos", "Av. Afonso Pena", "Via Expressa"] }],
                apoio_abastecimento: [{ nome: "Sede BPRTRAN / Gameleira", endereco: "Avenida Amazonas, 6227 - Gameleira, BH", maps_url: "https://www.google.com/maps/search/?api=1&query=Avenida+Amazonas+6227+Gameleira+BH" }],
                divisas: "Atuação em toda malha viária urbana de Belo Horizonte em apoio aos batalhões da 1ª RPM",
                saude_delegacias: [{ tipo: "Delegacia / DETRAN", nome: "DETRAN-MG / Plantão Acidentes", endereco: "Av. João Pinheiro, 417 - Centro, BH", telefone: "190" }],
                contatos: [{ setor: "COPOM / BPRTRAN", telefone: "190" }]
            },
            {
                nome: "39º BPM", cidade: "Contagem", regiao: "2ª RPM • RMBH", rede_radio: "REDE: 2ª RPM / 39º BPM",
                endereco_sede: "Rua Tiradentes, 2750 - Industrial, Contagem/MG", telefone_sou: "2ª RPM / Contagem",
                companhias: [{ nome: "Área Industrial / Eldorado", setor: "Industrial / Eldorado / Riacho das Pedras", endereco: "Rua Tiradentes, 2750 - Industrial, Contagem", telefone: "190", bairros: ["Eldorado", "Industrial", "Riacho das Pedras", "Novo Riacho", "Inconfidentes", "Água Branca", "Cidade Industrial", "Amazonas", "Bandeirantes", "Flamengo", "Monte Castelo", "Parque São João", "Santa Cruz Industrial"], vias: ["Av. João César de Oliveira", "Av. Cardeal Eugênio Pacelli", "Via Expressa", "BR-381"] }],
                apoio_abastecimento: [{ nome: "Sede 39º BPM", endereco: "Rua Tiradentes, 2750 - Industrial, Contagem/MG", maps_url: "https://www.google.com/maps/search/?api=1&query=Rua+Tiradentes+2750+Industrial+Contagem+MG" }],
                divisas: "18º BPM (Contagem) • 5º BPM (BH Oeste) • 41º BPM (Barreiro) • 48º BPM (Ibirité)",
                saude_delegacias: [
                    { tipo: "Condução / Plantão 24h", nome: "DRPC / Plantão 24h de Contagem (6ª DP)", endereco: "Rua Dr. José Américo Cançado Bahia, 1550 - Cidade Industrial, Contagem", telefone: "(31) 3351-2462" },
                    { tipo: "Saúde / Hospital", nome: "Hospital Municipal de Contagem (HMC)", endereco: "Av. João César de Oliveira, 4495 - Contagem", telefone: "(31) 3363-5800" }
                ],
                contatos: [{ setor: "SOU / 2ª RPM", telefone: "190" }]
            }
        ];

        async function loadExternalDadosJson() {
            const mergedUnits = new Map();
            AZIMUTE_EMBEDDED_BATTALIONS.forEach(u => {
                mergedUnits.set(u.nome.toLowerCase(), normalizeBattalionRecord(u, u.cidade));
            });
            try {
                localStorage.removeItem('azimute_unified_units_cache_v1');
                localStorage.removeItem('azimute_unified_units_cache_v2');
                localStorage.removeItem('azimute_unified_units_cache_v3');
                localStorage.removeItem('azimute_unified_units_cache_v4');
                const cached = localStorage.getItem('azimute_unified_units_cache_v5');
                if (cached) {
                    const arr = JSON.parse(cached);
                    if (Array.isArray(arr)) arr.forEach(u => mergedUnits.set(u.nome.toLowerCase(), u));
                }
            } catch (e) {}

            const files = [
                './data/shards/unidades-rmbh.json'
            ];

            await Promise.all(files.map(async (fileUrl) => {
                try {
                    const res = await fetch(fileUrl);
                    if (!res.ok) return;
                    const json = await res.json();
                    if (!json || typeof json !== 'object') return;

                    const candidates = [];
                    if (Array.isArray(json.rpm1)) candidates.push(...json.rpm1);
                    if (Array.isArray(json.rpm2)) candidates.push(...json.rpm2);
                    if (Array.isArray(json.units)) candidates.push(...json.units);
                    if (Array.isArray(json.unidades)) candidates.push(...json.unidades);
                    if (json.unidade || json.nome || json.batalhao) candidates.push(json);
                    if (!Array.isArray(json)) {
                        Object.values(json).forEach(val => {
                            if (val && typeof val === 'object' && (val.unidade || val.nome || val.batalhao || val.companhias || val.cias)) {
                                candidates.push(val);
                            }
                        });
                    }

                    candidates.forEach(item => {
                        const norm = normalizeBattalionRecord(item, fileUrl.includes('1rpm') || fileUrl.includes('1bpm') || fileUrl.includes('22') ? 'Belo Horizonte' : 'RMBH');
                        if (norm) {
                            const key = norm.nome.toLowerCase();
                            const prev = mergedUnits.get(key);
                            if (!prev || norm.companhias.length >= prev.companhias.length) {
                                mergedUnits.set(key, norm);
                            }
                        }
                    });
                } catch (e) {}
            }));

            const finalList = Array.from(mergedUnits.values());
            AZIMUTE_DB = { all: finalList, rpm1: finalList, rpm2: [] };
            if (typeof window.azSyncRpm1BattalionCards === "function") {
                window.azSyncRpm1BattalionCards();
            }
            if (typeof window.azimuteRefreshGeoDatasets === "function") {
                window.azimuteRefreshGeoDatasets();
            }
            if (typeof azimuteLastGeoLat === 'number' && typeof azimuteLastGeoLon === 'number' && typeof updateOfflineProximityData === 'function') {
                updateOfflineProximityData(azimuteLastGeoLat, azimuteLastGeoLon, null);
            }
            try {
                localStorage.setItem('azimute_unified_units_cache_v5', JSON.stringify(finalList));
            } catch (e) {}
        }

        window.azSyncRpm1BattalionCards = function() {
            const cards = document.querySelectorAll('#view-rpm1 [data-rpm1-bpm]');
            if (!cards.length || !AZIMUTE_DB || !Array.isArray(AZIMUTE_DB.all)) return;
            cards.forEach(card => {
                const bpmName = card.getAttribute('data-rpm1-bpm');
                const unit = AZIMUTE_DB.all.find(u => u.nome && u.nome.toLowerCase() === String(bpmName || '').toLowerCase());
                const status = card.querySelector('.rpm1-status');
                const alreadyLoaded = Boolean(status && /Dados Carregados/i.test(status.textContent || ''));
                const hasData = Boolean((unit && Array.isArray(unit.companhias) && unit.companhias.length > 0 && !unit.isSummaryOnly) || alreadyLoaded);
                const title = card.querySelector('.rpm1-title');
                const is16 = /16º/i.test(String(bpmName || ''));
                if (title) {
                    title.className = is16
                        ? 'rpm1-title text-sm font-bold text-[var(--az-text-secondary)]'
                        : 'rpm1-title text-sm font-semibold text-[#F5F5F5]';
                }
                if (!hasData && status && !alreadyLoaded) {
                    status.textContent = 'Nenhuma unidade cadastrada ainda';
                }
            });
        };
        loadExternalDadosJson();

        // Sobrescreve openBattalionPlaceholder para abrir qualquer Batalhão com seus dados reais
        const originalOpenPlaceholder = window.openBattalionPlaceholder;
        window.openBattalionPlaceholder = async function(unitName, city, address, initialSection) {
            const rawStr = String(unitName || '').trim();
            const bpmRx = rawStr.match(/(\d+)[º°]?\s*BPM/i);
            const directNorm = bpmRx ? (bpmRx[1] + 'bpm') : rawStr.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (['18bpm', '34bpm', '5bpm', '1bpm', '16bpm', '41bpm', '49bpm'].includes(directNorm)) {
                if (typeof window.showView === 'function') window.showView(directNorm);
                if (initialSection === 'apoio') {
                    const openApoio = () => {
                        const apoioBtn = document.querySelector('#view-' + directNorm + ' button[onclick*="apoio"], #view-' + directNorm + ' [data-subtab="apoio"]');
                        if (apoioBtn && typeof apoioBtn.click === 'function') apoioBtn.click();
                    };
                    if (typeof window.azimuteLoadViewModule === 'function') {
                        try { await window.azimuteLoadViewModule(directNorm); } catch (_) {}
                    }
                    setTimeout(openApoio, 120);
                }
                return;
            }
            if (typeof window.azimuteLoadViewModule === 'function') {
                try { await window.azimuteLoadViewModule('skeleton'); } catch (_) {}
            }
            if (!AZIMUTE_DB || !AZIMUTE_DB.all || AZIMUTE_DB.all.length === 0) {
                await loadExternalDadosJson();
            }
            let foundUnit = null;
            if (AZIMUTE_DB && Array.isArray(AZIMUTE_DB.all)) {
                const cleanBase = rawStr.replace(/\([^)]*\)/g, '').trim();
                const targetNorm = cleanBase.toLowerCase().replace(/[^a-z0-9]/g, '');
                const tokens = cleanBase.toLowerCase().split(/\s+/).filter(t => t.length >= 3);
                const aliasNorm = targetNorm === 'bptran' ? 'bprtran' : (targetNorm === 'bprtran' ? 'bptran' : targetNorm);
                foundUnit = AZIMUTE_DB.all.find(u => {
                    const n = String(u.nome || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                    return n === targetNorm || n === aliasNorm;
                }) || AZIMUTE_DB.all.find(u => {
                    const un = String(u.nome || '').toLowerCase();
                    return un.includes(cleanBase.toLowerCase()) || (tokens.length > 0 && tokens.every(t => un.includes(t)));
                }) || AZIMUTE_DB.all.find(u => {
                    const un = String(u.nome || '').toLowerCase();
                    return tokens.length > 0 && tokens.some(t => un.includes(t));
                });
            }

            currentDrawerUnit = foundUnit || {
                nome: unitName,
                cidade: city,
                regiao: city,
                rede_radio: 'REDE: ' + unitName,
                endereco_sede: address,
                telefone_sou: 'Em cadastramento',
                status: 'Nenhuma unidade cadastrada ainda',
                companhias: [],
                apoio_abastecimento: [],
                divisas: 'Envie as divisas desta unidade no chat para preenchermos no arquivo dados.json.',
                saude_delegacias: [],
                contatos: [{ setor: 'SOU', telefone: 'Em cadastramento' }, { setor: 'INTELIGÊNCIA - ' + unitName, telefone: 'Em cadastramento' }]
            };

            const elTitle = document.getElementById('skeletonTitle');
            const elSub = document.getElementById('skeletonSubtitle');
            const elRadio = document.getElementById('skeletonRadioBadge');
            const elStatus = document.getElementById('skeletonStatusBadge');
            const elMaps = document.getElementById('skeletonMapsBtn');
            if (elTitle) elTitle.textContent = currentDrawerUnit.nome + ' • ' + currentDrawerUnit.cidade;
            if (elSub) elSub.textContent = 'Sede: ' + currentDrawerUnit.endereco_sede;
            if (elRadio) elRadio.textContent = currentDrawerUnit.rede_radio || ('REDE: ' + currentDrawerUnit.nome);
            if (elStatus) elStatus.textContent = currentDrawerUnit.status || 'Nenhuma unidade cadastrada ainda';
            if (elMaps) elMaps.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(currentDrawerUnit.endereco_sede + ' ' + currentDrawerUnit.cidade);

            const activeBadge = document.getElementById('activeUnitBadge');
            const activeName = document.getElementById('activeUnitName');
            if (activeBadge) activeBadge.classList.remove('hidden');
            if (activeName) activeName.textContent = currentDrawerUnit.nome;

            showView('skeleton');
            switchDrawerTab('cias');
            const skSec = document.getElementById('view-skeleton');
            if (skSec && typeof lucide !== 'undefined' && typeof lucide.createIcons === 'function') {
                try { lucide.createIcons({ root: skSec }); } catch (_) {}
            }
        };

        window.switchDrawerTab = function switchDrawerTab(tab) {
            ['cias', 'apoio', 'divisas', 'orgaos', 'contatos'].forEach(t => {
                const btn = document.getElementById('dtab-' + t);
                if (btn) {
                    btn.className = (t === tab)
                        ? 'px-3.5 py-2 rounded-lg bg-pmmg-khaki text-pmmg-black font-bold flex items-center gap-1.5'
                        : 'px-3.5 py-2 rounded-lg bg-[var(--az-bg)] text-gray-300 border border-[rgba(255,255,255,0.07)] font-medium flex items-center gap-1.5';
                }
            });

            const container = document.getElementById('drawerDynamicBody');
            if (!currentDrawerUnit || !container) return;

            if (tab === 'cias') {
                const cias = currentDrawerUnit.companhias || [];
                if (cias.length === 0) {
                    container.innerHTML = `
                        <div class="bg-[var(--az-surface)] p-5 rounded-xl border border-[rgba(255,255,255,0.07)] space-y-2">
                            <span class="text-[12px] bg-pmmg-khakiBadge text-pmmg-khaki font-bold px-2.5 py-0.5 rounded uppercase">Nenhuma unidade cadastrada ainda</span>
                            <h4 class="text-lg font-bold text-[var(--az-text-primary)]">Companhias do ${currentDrawerUnit.nome}</h4>
                            <p class="text-xs text-gray-400">Nenhuma unidade cadastrada ainda de Companhias, Bairros e Vias do <strong>${currentDrawerUnit.nome}</strong> via <code>dados.json</code>.</p>
                        </div>`;
                } else {
                    container.innerHTML = cias.map((c, idx) => {
                        const allB = c.bairros || [];
                        const primB = allB.slice(0, 5);
                        const restB = allB.slice(5);
                        const allV = c.vias || [];
                        const dId = 'drawer_' + idx;
                        const telClean = (c.telefone || '').split('/')[0].replace(/\D/g, '');
                        return `
                        <div class="bg-[var(--az-surface)] p-3.5 sm:p-4 rounded-xl border border-[rgba(255,255,255,0.07)] overflow-hidden">
                            <div onclick="toggleDrawerCiaAccordion('${dId}')" id="drawerCiaHdr-${dId}" role="button" tabindex="0" aria-expanded="false" class="flex justify-between items-center gap-2 cursor-pointer select-none min-h-[44px]">
                                <div class="min-w-0">
                                    <h4 class="text-lg sm:text-xl font-military text-pmmg-khaki uppercase leading-none">${c.nome}${c.setor ? ' • ' + c.setor : ''}</h4>
                                    ${c.endereco ? `<p class="text-[12px] text-gray-400 mt-1 truncate">${c.endereco}</p>` : ''}
                                </div>
                                <div class="flex items-center gap-1.5 shrink-0" onclick="event.stopPropagation()">
                                    ${telClean ? `<a href="tel:${telClean}" class="px-2 py-1 bg-[var(--az-bg)] border border-pmmg-gold/40 rounded-lg text-xs font-mono font-bold text-pmmg-gold hover:bg-pmmg-border min-h-[36px] inline-flex items-center">${c.telefone}</a>` : ''}
                                    <button type="button" onclick="toggleDrawerCiaAccordion('${dId}')" class="p-2 bg-[var(--az-bg)] text-pmmg-khaki border border-pmmg-gold/40 rounded-lg hover:bg-pmmg-border min-w-[36px] min-h-[36px] flex items-center justify-center" title="Expandir Companhia"><i data-lucide="chevron-down" id="icoDrawerCia-${dId}" class="w-4 h-4 transition-transform duration-200"></i></button>
                                </div>
                            </div>
                            <div id="drawerCiaBody-${dId}" class="az-drawer-cia-acc-body hidden space-y-2.5 pt-3 mt-2.5 border-t border-[rgba(255,255,255,0.07)]">
                                <p class="text-xs text-gray-300 flex flex-wrap items-center justify-between gap-2">
                                    <span><strong>Endereço:</strong> ${c.endereco || ''}</span>
                                    ${c.endereco ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.endereco + ' ' + currentDrawerUnit.cidade)}" target="_blank" class="text-[12px] font-bold text-pmmg-khaki underline shrink-0">Abrir no Maps</a>` : ''}
                                </p>
                                <div class="text-[12px] space-y-1.5">
                                    <div class="flex items-center justify-between">
                                        <strong class="text-pmmg-khaki">Principais Bairros:</strong>
                                        ${restB.length > 0 ? `<button type="button" onclick="toggleCiaMoreBairros('${dId}')" id="btnMoreBairros-${dId}" class="px-2 py-0.5 rounded bg-[var(--az-bg)] hover:bg-pmmg-border text-pmmg-khaki border border-pmmg-gold/40 text-[12px] font-bold cursor-pointer">Ver mais (${restB.length})</button>` : ''}
                                    </div>
                                    <div class="flex flex-wrap gap-1">
                                        ${primB.map(b => `<span class="px-2 py-0.5 bg-[var(--az-bg)] border border-[rgba(255,255,255,0.07)] rounded text-gray-200 inline-flex items-center gap-1">${b}</span>`).join('')}
                                    </div>
                                    ${restB.length > 0 ? `<div id="moreBairros-${dId}" class="hidden flex-wrap gap-1 pt-1 border-t border-[rgba(255,255,255,0.07)]/60">${restB.map(b => `<span class="px-2 py-0.5 bg-[var(--az-bg)] border border-[rgba(255,255,255,0.07)] rounded text-gray-300 inline-flex items-center gap-1">${b}</span>`).join('')}</div>` : ''}
                                </div>
                                ${allV.length > 0 ? `<div class="bg-[var(--az-bg)] border border-[rgba(255,255,255,0.07)] rounded-lg p-2.5 space-y-1.5 text-[12px]"><strong class="text-pmmg-khaki block">Principais Corredores e Ruas:</strong><div class="flex flex-wrap gap-1">${allV.map(v => `<span class="px-2 py-0.5 bg-[var(--az-surface)] border border-[rgba(255,255,255,0.07)] rounded text-gray-200">${v}</span>`).join('')}</div></div>` : ''}
                            </div>
                        </div>`;
                    }).join('');
                }
            } else if (tab === 'apoio') {
                const apoios = currentDrawerUnit.apoio_abastecimento || [];
                container.innerHTML = apoios.length ? apoios.map(a => `
                    <div class="bg-[var(--az-surface)] p-4 rounded-xl border border-[rgba(255,255,255,0.07)] flex justify-between items-center gap-3">
                        <div class="min-w-0 flex-1">
                            <h4 class="font-bold text-[var(--az-text-primary)] text-sm">${a.nome}</h4>
                            <p class="text-xs text-gray-400">${a.endereco}</p>
                        </div>
                        <a href="${a.maps_url || '#'}" target="_blank" class="px-3 py-1.5 bg-[var(--az-bg)] text-pmmg-khaki border border-[rgba(255,255,255,0.07)] rounded text-xs font-bold whitespace-nowrap shrink-0" style="white-space:nowrap;flex-shrink:0;width:auto;">Maps</a>
                    </div>`).join('') : `
                    <div class="bg-[var(--az-surface)] p-5 rounded-xl border border-[rgba(255,255,255,0.07)]">
                        <h4 class="text-base font-bold text-[var(--az-text-primary)]">Pontos de Apoio e Abastecimento (${currentDrawerUnit.nome})</h4>
                        <p class="text-xs text-gray-400 mt-1">Nenhuma unidade cadastrada ainda de apoio e abastecimento desta unidade via <code>dados.json</code>.</p>
                    </div>`;
                if (typeof window.azInjectPrimeIntoDrawerApoio === 'function') {
                    window.azInjectPrimeIntoDrawerApoio(container, currentDrawerUnit);
                }
            } else if (tab === 'divisas') {
                container.innerHTML = `
                    <div class="bg-[var(--az-surface)] p-5 rounded-xl border border-[rgba(255,255,255,0.07)] space-y-2">
                        <span class="text-[12px] bg-pmmg-khakiBadge text-pmmg-gold font-bold px-2.5 py-0.5 rounded uppercase">Mapeamento Territorial</span>
                        <h4 class="text-lg font-bold text-[var(--az-text-primary)]">Divisas & Pontos de Cerco do ${currentDrawerUnit.nome}</h4>
                        <p class="text-xs text-gray-200 leading-relaxed">${currentDrawerUnit.divisas || 'Em alimentação.'}</p>
                    </div>`;
            } else if (tab === 'orgaos' && typeof window.azRenderDrawerOrgaosTab === 'function') {
                window.azRenderDrawerOrgaosTab(container, currentDrawerUnit);
            } else if (false && tab === 'orgaos') {
                const orgaos = currentDrawerUnit.saude_delegacias || [];
                container.innerHTML = orgaos.length ? orgaos.map(o => `
                    <div class="bg-[var(--az-surface)] p-4 rounded-xl border border-[rgba(255,255,255,0.07)]">
                        <span class="text-[12px] text-pmmg-khaki font-bold uppercase">${o.tipo}</span>
                        <h4 class="text-base font-bold text-[var(--az-text-primary)]">${o.nome}</h4>
                        <p class="text-xs text-gray-300">${o.endereco} • Tel: ${o.telefone || '--'}</p>
                    </div>`).join('') : `
                    <div class="bg-[var(--az-surface)] p-5 rounded-xl border border-[rgba(255,255,255,0.07)]">
                        <h4 class="text-base font-bold text-[var(--az-text-primary)]">UPAs, Hospitais e CEFLAN (${currentDrawerUnit.nome})</h4>
                        <p class="text-xs text-gray-400 mt-1">Nenhuma unidade cadastrada ainda de saúde e delegacias desta unidade.</p>
                    </div>`;
            } else if (tab === 'contatos') {
                const contatos = currentDrawerUnit.contatos || [];
                const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
                const rowsHtml = contatos.map(ct => {
                    const telRaw = String(ct.telefone || '').trim();
                    const telDigits = telRaw.replace(/\D/g, '');
                    const telHref = telDigits.length === 10 && telDigits.startsWith('31') ? `tel:0${telDigits}` : (telDigits ? `tel:${telDigits}` : '#');
                    const telEsc = esc(telRaw);
                    const setorEsc = esc(ct.setor);
                    const actionsHtml = telDigits
                        ? `<div class="flex items-center justify-end gap-1.5"><a href="${telHref}" class="p-1.5 bg-[#1C1C1F] text-[var(--az-text-secondary)] rounded-lg" title="Ligar"><i data-lucide="phone" class="w-3.5 h-3.5"></i></a><button type="button" onclick="copyToClipboard('${telEsc}')" class="p-1.5 bg-[#1C1C1F] text-gray-300 rounded-lg" title="Copiar"><i data-lucide="copy" class="w-3.5 h-3.5"></i></button></div>`
                        : `<span class="text-[12px] text-gray-500">—</span>`;
                    return `<tr class="hover:bg-[#1A1A1E] border-b border-[rgba(255,255,255,0.07)]"><td class="p-2.5 sm:p-3 font-sans font-medium text-[var(--az-text-primary)] break-words">${setorEsc}</td><td class="p-2.5 sm:p-3 text-[var(--az-text-secondary)] font-mono font-bold break-words sm:whitespace-nowrap">${telEsc}</td><td class="p-2.5 sm:p-3 text-right w-px whitespace-nowrap">${actionsHtml}</td></tr>`;
                }).join('');
                container.innerHTML = `<div class="font-sans"><div class="bg-[var(--az-surface)] rounded-xl overflow-hidden"><table class="az-contacts-table w-full text-left text-xs"><thead class="bg-[var(--az-bg)] text-[var(--az-text-secondary)]"><tr class="border-b border-[rgba(255,255,255,0.07)]"><th class="p-2.5 sm:p-3 font-semibold">Local</th><th class="p-2.5 sm:p-3 font-semibold">Telefone</th><th class="p-2.5 sm:p-3 font-semibold text-right">Ações</th></tr></thead><tbody>${rowsHtml}</tbody></table></div></div>`;
            }
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }
window.switch16Tab=function(t){document.querySelectorAll('.sub16-content').forEach(e=>e.classList.add('hidden'));document.querySelectorAll('.nav-16-tab').forEach(b=>b.className='nav-16-tab px-3.5 py-2 rounded-lg bg-[var(--az-bg)] text-gray-300 border border-[rgba(255,255,255,0.07)]');const s=document.getElementById('sub16-'+t),a=document.getElementById('tab-16-'+t);if(s)s.classList.remove('hidden');if(a)a.className='nav-16-tab px-3.5 py-2 rounded-lg bg-[var(--az-surface)] text-pmmg-khaki border border-pmmg-gold font-extrabold';if(t==='apoio'&&typeof window.azInjectPrimeIntoBattalionView==='function'){window.azInjectPrimeIntoBattalionView('16');}};
window.toggle16CiaAccordion=function(id){toggleBattalionCiaAccordion('16','16-'+id);};
window.filter16BpmContent=function(q){const s=String(q||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');document.querySelectorAll('#view-16bpm [data-cia-card]').forEach(c=>{const ok=!s||c.textContent.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(s);c.classList.toggle('hidden',!ok);if(ok&&s){const b=c.querySelector('.az-cia-acc-body');if(b)b.classList.remove('hidden');}});};
window.save16NotepadContent=function(){const t=document.getElementById('notepad16');if(t)localStorage.setItem('pmmg_16bpm_notepad',t.value);};

(function () {
    function azPrimeNorm(str) {
        return String(str || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function azPrimeEsc(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function azResolvePrimePostoCoords(p) {
        if (!p) return null;
        const directLat = Number(p.lat);
        const directLng = Number(p.lng !== undefined ? p.lng : p.lon);
        if (Number.isFinite(directLat) && Number.isFinite(directLng)) {
            return { lat: directLat, lng: directLng, approx: false };
        }
        const nSub = azPrimeNorm(p.bairro);
        const nCity = azPrimeNorm(p.cidade);
        if (typeof AZIMUTE_UNIDADES_GEO !== 'undefined' && Array.isArray(AZIMUTE_UNIDADES_GEO)) {
            let best = null;
            for (let i = 0; i < AZIMUTE_UNIDADES_GEO.length; i++) {
                const u = AZIMUTE_UNIDADES_GEO[i];
                if (!u || !Number.isFinite(Number(u.lat)) || !Number.isFinite(Number(u.lon))) continue;
                const uBairro = azPrimeNorm(u.bairro);
                const uCidade = azPrimeNorm(u.cidade);
                if (nSub && uBairro && (uBairro === nSub || uBairro.includes(nSub) || nSub.includes(uBairro))) {
                    best = u;
                    break;
                }
                if (!best && nCity && uCidade && (uCidade === nCity || uCidade.includes(nCity) || nCity.includes(uCidade))) {
                    best = u;
                }
            }
            if (best) {
                return { lat: Number(best.lat), lng: Number(best.lon), approx: true, refLabel: best.bairro || best.cidade || '' };
            }
        }
        if (nCity === 'belo horizonte') return { lat: -19.9191, lng: -43.9386, approx: true, refLabel: 'Belo Horizonte' };
        if (nCity === 'contagem') return { lat: -19.9162, lng: -44.0809, approx: true, refLabel: 'Contagem' };
        return null;
    }

    function azPrimeBuildRouteUrl(p) {
        const coords = azResolvePrimePostoCoords(p);
        if (coords) {
            return 'https://www.google.com/maps/dir/?api=1&destination=' + coords.lat.toFixed(6) + ',' + coords.lng.toFixed(6) + '&travelmode=driving';
        }
        const dest = [p.enderecoCompleto, p.bairro, p.cidade, p.uf || 'MG'].filter(Boolean).join(', ');
        return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(dest) + '&travelmode=driving';
    }

    function azFindNearestPrimePosto(city, suburb) {
        const list = Array.isArray(window.AZIMUTE_PRIME_POSTOS) ? window.AZIMUTE_PRIME_POSTOS : [];
        if (!list.length) return null;
        const nCity = azPrimeNorm(city);
        const nSub = azPrimeNorm(suburb);

        if (nCity && nSub) {
            const exact = list.find(p => azPrimeNorm(p.cidade) === nCity && azPrimeNorm(p.bairro) === nSub);
            if (exact) return exact;
            const partial = list.find(p => {
                const pc = azPrimeNorm(p.cidade);
                const pb = azPrimeNorm(p.bairro);
                return (pc === nCity || pc.includes(nCity) || nCity.includes(pc)) &&
                       pb && (pb.includes(nSub) || nSub.includes(pb));
            });
            if (partial) return partial;
        }
        if (nCity) {
            const byCity = list.find(p => {
                const pc = azPrimeNorm(p.cidade);
                return pc === nCity || pc.includes(nCity) || nCity.includes(pc);
            });
            if (byCity) return byCity;
        }
        return list.find(p => azPrimeNorm(p.cidade) === 'belo horizonte') || list[0];
    }

    function azPrimeTitleCase(str, options) {
        const opts = options || {};
        const preps = new Set(['da', 'de', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'nas', 'nos', 'a', 'o', 'as', 'os', 'com', 'para', 'por']);
        const acronyms = new Set(['MG', 'BH', 'BR', 'KM', 'PM', 'PMMG', 'UPA', 'SEPLAG']);
        const raw = String(str || '').replace(/\s+/g, ' ').trim();
        if (!raw) return '';
        const tokens = raw.split(' ');
        return tokens.map((tok, idx) => {
            if (!tok) return '';
            const match = tok.match(/^([^A-Za-zÀ-ÿ0-9]*)([A-Za-zÀ-ÿ0-9-]+)([^A-Za-zÀ-ÿ0-9]*)$/);
            if (!match) return tok;
            const lead = match[1] || '';
            const core = match[2] || '';
            const trail = match[3] || '';
            if (/^\d+$/.test(core)) return tok;
            const upper = core.toUpperCase();
            if (acronyms.has(upper) && !(opts.sentenceCase && idx > 0)) {
                return lead + upper + trail;
            }
            const lower = core.toLowerCase();
            if (opts.sentenceCase) {
                return lead + (idx === 0 ? (lower.charAt(0).toUpperCase() + lower.slice(1)) : lower) + trail;
            }
            if (idx > 0 && preps.has(lower)) {
                return lead + lower + trail;
            }
            const parts = lower.split('-').map((p, pIdx) => {
                if (!p) return '';
                if ((idx > 0 || pIdx > 0) && preps.has(p)) return p;
                return p.charAt(0).toUpperCase() + p.slice(1);
            });
            return lead + parts.join('-') + trail;
        }).join(' ');
    }

    function azFormatPrimeAddress(enderecoCompleto, bairro, cidade) {
        const cleanAddr = azPrimeTitleCase(String(enderecoCompleto || '').replace(/\s*[—-]\s*$/g, ''));
        const bNorm = azPrimeNorm(bairro);
        const cNorm = azPrimeNorm(cidade);
        const bFmt = azPrimeTitleCase(bairro);
        const cFmt = cNorm === 'belo horizonte' ? 'BH' : azPrimeTitleCase(cidade);
        const locParts = [];
        if (bFmt && !azPrimeNorm(cleanAddr).includes(bNorm)) locParts.push(bFmt);
        if (cFmt && !azPrimeNorm(cleanAddr).includes(cNorm)) locParts.push(cFmt);
        const locStr = locParts.join(', ');
        if (cleanAddr && locStr) return cleanAddr + ' • ' + locStr;
        return cleanAddr || locStr || 'Endereço não informado';
    }

    function azFormatPrimePhone(telefone) {
        const raw = String(telefone || '').replace(/^tel:\s*/i, '').trim();
        if (!raw) return '';
        const digits = raw.replace(/\D/g, '');
        if (digits.length === 11) {
            return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 7) + '-' + digits.slice(7);
        }
        if (digits.length === 10) {
            return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 6) + '-' + digits.slice(6);
        }
        return raw;
    }

    function azFormatPrimeSchedule(horario) {
        const raw = String(horario || '').replace(/^hor[aá]rio\s*:\s*/i, '').replace(/\.+$/g, '').trim();
        if (!raw) return '';
        const dayMap = {
            'segunda-feira': 'Seg', 'segunda': 'Seg', 'seg': 'Seg',
            'terca-feira': 'Ter', 'terça-feira': 'Ter', 'terca': 'Ter', 'terça': 'Ter', 'ter': 'Ter',
            'quarta-feira': 'Qua', 'quarta': 'Qua', 'qua': 'Qua',
            'quinta-feira': 'Qui', 'quinta': 'Qui', 'qui': 'Qui',
            'sexta-feira': 'Sex', 'sexta': 'Sex', 'sex': 'Sex',
            'sabado': 'Sáb', 'sábado': 'Sáb', 'sab': 'Sáb', 'sáb': 'Sáb',
            'domingo': 'Dom', 'dom': 'Dom',
            'feriados': 'Feriados', 'feriado': 'Feriado'
        };
        const fmtTime = (h, m) => (m && m !== '00') ? (String(h).padStart(2, '0') + 'h' + m) : (String(h).padStart(2, '0') + 'h');
        const segments = raw
            .replace(/\bhs?\s*[:.;]*/gi, ' | ')
            .split(/\s*(?:\||;|\/|\r?\n)\s*/)
            .map(s => s.trim())
            .filter(Boolean);
        const formattedSegments = [];
        let recognizedAll = segments.length > 0;
        for (const seg of segments) {
            const m = seg.match(/^([A-Za-zÀ-ÿ-]+(?:\s*(?:a|à|até|e|,)\s*[A-Za-zÀ-ÿ-]+)*)\s+(?:das|de)?\s*(\d{1,2})[:h](\d{2})?\s*(?:às|as|a|-|–)\s*(\d{1,2})[:h](\d{2})?$/i);
            if (!m) {
                recognizedAll = false;
                break;
            }
            const daysRaw = m[1].trim()
                .replace(/\s+(?:a|à|até)\s+/gi, '–')
                .replace(/\s+e\s+/gi, ' e ');
            const daysCompact = daysRaw.replace(/[A-Za-zÀ-ÿ-]+/g, (w) => dayMap[w.toLowerCase()] || w);
            formattedSegments.push(daysCompact + ' ' + fmtTime(m[2], m[3]) + '–' + fmtTime(m[4], m[5]));
        }
        if (recognizedAll && formattedSegments.length) {
            return formattedSegments.join(' • ');
        }
        return raw.replace(/\bhs?\s*:/gi, 'h •').replace(/\bhs\b\.?/gi, 'h').replace(/\s+/g, ' ').trim();
    }

    function azFormatPrimeMetadata(telefone, horario) {
        const parts = [];
        const telFmt = azFormatPrimePhone(telefone);
        const horFmt = azFormatPrimeSchedule(horario);
        if (telFmt) parts.push(telFmt);
        if (horFmt) parts.push(horFmt);
        return parts.length ? parts.join(' • ') : 'Contato e horário não informados';
    }

    function azUpdateHomePrimeFuelCard(city, suburb) {
        const posto = azFindNearestPrimePosto(city, suburb);
        if (!posto) return;
        const elCard = document.getElementById('homeSupportPrimeFuelCard');
        const elName = document.getElementById('homeClosestPrimeFuelName');
        const elBand = document.getElementById('homeClosestPrimeFuelBandeira');
        const elAddr = document.getElementById('homeClosestPrimeFuelAddr');
        const elInfo = document.getElementById('homeClosestPrimeFuelInfo');
        const elDist = document.getElementById('homeClosestPrimeFuelDist');
        const elBtn = document.getElementById('homeClosestPrimeFuelRouteBtn');

        const fmtName = azPrimeTitleCase(posto.nomeFantasia || posto.razaoSocial || 'Posto PRIME');
        if (elName) elName.textContent = fmtName;
        if (elBand) elBand.textContent = azPrimeTitleCase(posto.bandeira || 'PRIME', { sentenceCase: true });
        if (elAddr) {
            elAddr.textContent = azFormatPrimeAddress(posto.enderecoCompleto, posto.bairro, posto.cidade);
        }
        if (elInfo) {
            elInfo.textContent = azFormatPrimeMetadata(posto.telefone, posto.horarioFuncionamento);
        }

        const coords = azResolvePrimePostoCoords(posto);
        const hasGps = typeof azimuteLastGeoLat === 'number' && typeof azimuteLastGeoLon === 'number';
        if (elDist) {
            if (coords && hasGps) {
                const distKm = azimuteCalcDistKm(azimuteLastGeoLat, azimuteLastGeoLon, coords.lat, coords.lng);
                const driveEst = calcEstimatedDriveMinutes(distKm);
                elDist.textContent = '~' + driveEst.roadKm + 'km' + (coords.approx ? ' • Aprox.' : '');
            } else {
                elDist.textContent = 'PRIME MG';
            }
            elDist.classList.remove('hidden');
        }
        if (elBtn) {
            elBtn.href = azPrimeBuildRouteUrl(posto);
            if (coords) {
                elBtn.dataset.lat = String(coords.lat);
                elBtn.dataset.lng = String(coords.lng);
                elBtn.dataset.approx = coords.approx ? '1' : '0';
            } else {
                delete elBtn.dataset.lat;
                delete elBtn.dataset.lng;
                delete elBtn.dataset.approx;
            }
            elBtn.dataset.name = fmtName;
        }
        if (elCard && coords) {
            elCard.dataset.lat = String(coords.lat);
            elCard.dataset.lng = String(coords.lng);
        }
    }

    function azGetPrimePostosForUnit(unitLabel, cidades, bairros, companhias) {
        const list = Array.isArray(window.AZIMUTE_PRIME_POSTOS) ? window.AZIMUTE_PRIME_POSTOS : [];
        if (!list.length) return { items: [], matchedBy: 'none' };

        const normCities = (Array.isArray(cidades) ? cidades : [cidades]).map(azPrimeNorm).filter(Boolean);
        const normBairros = new Set((Array.isArray(bairros) ? bairros : []).map(azPrimeNorm).filter(Boolean));

        const ciaByBairro = new Map();
        if (Array.isArray(companhias)) {
            companhias.forEach(c => {
                (c.bairros || []).forEach(b => {
                    const nb = azPrimeNorm(b);
                    if (nb && !ciaByBairro.has(nb)) ciaByBairro.set(nb, c.nome || '');
                });
            });
        }
        if (window.AzTerritoryLookup && Array.isArray(window.AzTerritoryLookup.VERIFIED_BAIRROS_INDEX)) {
            const nUnit = azPrimeNorm(unitLabel);
            window.AzTerritoryLookup.VERIFIED_BAIRROS_INDEX.forEach(entry => {
                if (nUnit && azPrimeNorm(entry.bpm) === nUnit) {
                    if (entry.cidade && !normCities.includes(azPrimeNorm(entry.cidade))) {
                        normCities.push(azPrimeNorm(entry.cidade));
                    }
                    (entry.bairros || []).forEach(b => {
                        const nb = azPrimeNorm(b);
                        if (nb) {
                            normBairros.add(nb);
                            if (entry.cia && !ciaByBairro.has(nb)) ciaByBairro.set(nb, entry.cia);
                        }
                    });
                }
            });
        }

        const cityMatches = normCities.length
            ? list.filter(p => {
                const pc = azPrimeNorm(p.cidade);
                return normCities.some(nc => pc === nc || pc.includes(nc) || nc.includes(pc));
            })
            : [];

        const bairroMatches = normBairros.size
            ? cityMatches.filter(p => {
                const pb = azPrimeNorm(p.bairro);
                if (!pb) return false;
                if (normBairros.has(pb)) return true;
                for (const nb of normBairros) {
                    if (nb.length >= 4 && (pb.includes(nb) || nb.includes(pb))) return true;
                }
                return false;
            }).map(p => {
                const pb = azPrimeNorm(p.bairro);
                let cia = ciaByBairro.get(pb) || '';
                if (!cia) {
                    for (const [nb, cName] of ciaByBairro.entries()) {
                        if (nb.length >= 4 && (pb.includes(nb) || nb.includes(pb))) { cia = cName; break; }
                    }
                }
                return Object.assign({}, p, { _cia: cia });
            })
            : [];

        if (bairroMatches.length > 0) {
            return { items: bairroMatches, matchedBy: 'bairro' };
        }
        return { items: cityMatches.slice(0, 25), matchedBy: 'cidade' };
    }

    function azRenderPrimeApoioSection(unitLabel, cidades, bairros, companhias) {
        const res = azGetPrimePostosForUnit(unitLabel, cidades, bairros, companhias);
        const items = res.items;
        const subtitle = res.matchedBy === 'bairro'
            ? `Postos credenciados na área (${items.length} encontrado${items.length === 1 ? '' : 's'} por cidade + bairro)`
            : (items.length ? `Postos credenciados no município (${items.length} exibidos)` : 'Nenhum posto PRIME localizado para esta área.');

        const cardsHtml = items.length ? items.map(p => {
            const telDigits = String(p.telefone || '').replace(/\D/g, '');
            const telHref = telDigits.length === 10 && telDigits.startsWith('31') ? `tel:0${telDigits}` : (telDigits ? `tel:${telDigits}` : '');
            const ciaBadge = p._cia ? `<span class="text-[12px] font-bold px-1.5 py-0.5 rounded bg-[#1C1C1F] text-gray-200 border border-[#2E2E33]">${azPrimeEsc(p._cia)}</span>` : '';
            return `
            <div class="bg-[var(--az-surface)] p-3.5 rounded-xl border border-[rgba(255,255,255,0.07)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <strong class="text-sm font-bold text-[#F5F5F5] break-words">${azPrimeEsc(p.nomeFantasia || p.razaoSocial)}</strong>
                        <span class="text-[12px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#1C1C1F] text-[var(--az-text-secondary)] border border-[#C5A869]/40">${azPrimeEsc(p.bandeira || 'PRIME')}</span>
                        ${ciaBadge}
                    </div>
                    <p class="text-xs text-gray-300 break-words">${azPrimeEsc(p.enderecoCompleto)} — ${azPrimeEsc(p.bairro)}${p.cidade ? ' • ' + azPrimeEsc(p.cidade) : ''}</p>
                    <p class="text-[12px] text-gray-400 break-words">
                        ${telHref ? `<a href="${telHref}" class="text-[var(--az-text-secondary)] font-mono font-semibold underline">${azPrimeEsc(p.telefone)}</a>` : `<span>${azPrimeEsc(p.telefone || 'Tel: --')}</span>`}
                        ${p.horarioFuncionamento ? ` • Horário: ${azPrimeEsc(p.horarioFuncionamento)}` : ''}
                    </p>
                </div>
                <a href="${azPrimeBuildRouteUrl(p)}" target="_blank" class="az-route-btn min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0">
                    <span>Rota</span>
                </a>
            </div>`;
        }).join('') : `<p class="text-xs text-gray-400">Nenhum posto PRIME encontrado para os bairros/cidades desta unidade.</p>`;

        return `
        <div class="bg-[var(--az-bg)] border border-[#C5A869]/40 rounded-xl p-4 space-y-3 mt-4">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(255,255,255,0.07)] pb-2.5">
                <div>
                    <span class="text-[12px] font-bold uppercase tracking-wider text-[var(--az-text-secondary)] block">Rede Credenciada SEPLAG-MG</span>
                    <h4 class="text-base font-bold text-[#F5F5F5]">Abastecimento (PRIME) — ${azPrimeEsc(unitLabel)}</h4>
                </div>
                <span class="text-[12px] font-mono text-[var(--az-text-secondary)]">${azPrimeEsc(subtitle)}</span>
            </div>
            <div class="space-y-2.5">${cardsHtml}</div>
        </div>`;
    }

    function azInjectPrimeIntoBattalionView(unitNum) {
        const num = String(unitNum || '');
        const subApoio = document.getElementById(`sub${num}-apoio`);
        if (!subApoio) return;

        const cityMap = {
            '1': ['Belo Horizonte'],
            '5': ['Belo Horizonte'],
            '16': ['Belo Horizonte'],
            '18': ['Contagem'],
            '34': ['Belo Horizonte'],
            '41': ['Belo Horizonte'],
            '49': ['Belo Horizonte']
        };
        const unitLabel = `${num}º BPM`;
        const cidades = cityMap[num] || ['Belo Horizonte'];
        const bairros = [];
        const ciasContainer = document.getElementById(`sub${num}-cias`);
        if (ciasContainer) {
            ciasContainer.querySelectorAll('span.rounded').forEach(sp => {
                const txt = (sp.textContent || '').trim();
                if (txt && txt.length >= 3 && txt.length <= 45) bairros.push(txt);
            });
        }

        let block = document.getElementById(`azPrimeApoioBlock-${num}`);
        if (!block) {
            block = document.createElement('div');
            block.id = `azPrimeApoioBlock-${num}`;
            subApoio.appendChild(block);
        }
        block.innerHTML = azRenderPrimeApoioSection(unitLabel, cidades, bairros, []);
    }

    function azInjectPrimeIntoDrawerApoio(container, unitObj) {
        if (!container || !unitObj) return;
        const unitBairros = (unitObj.companhias || []).flatMap(c => Array.isArray(c.bairros) ? c.bairros : []);
        const wrapper = document.createElement('div');
        wrapper.id = 'azPrimeApoioBlock-drawer';
        wrapper.innerHTML = azRenderPrimeApoioSection(unitObj.nome || 'Unidade', [unitObj.cidade || ''], unitBairros, unitObj.companhias || []);
        container.appendChild(wrapper);
    }

    window.azFindNearestPrimePosto = azFindNearestPrimePosto;
    window.azUpdateHomePrimeFuelCard = azUpdateHomePrimeFuelCard;
    window.azRenderPrimeApoioSection = azRenderPrimeApoioSection;
    window.azInjectPrimeIntoBattalionView = azInjectPrimeIntoBattalionView;
    window.azInjectPrimeIntoDrawerApoio = azInjectPrimeIntoDrawerApoio;

    const AZ_PRIME_RMBH_PRIORITY = [
        'BELO HORIZONTE', 'CONTAGEM', 'BETIM', 'RIBEIRAO DAS NEVES', 'IBIRITE',
        'SANTA LUZIA', 'SABARA', 'NOVA LIMA', 'VESPASIANO', 'LAGOA SANTA',
        'PEDRO LEOPOLDO', 'ESMERALDAS', 'BRUMADINHO', 'MATEUS LEME', 'IGARAPE',
        'JUATUBA', 'SARZEDO', 'MARIO CAMPOS', 'SAO JOAQUIM DE BICAS', 'CAETE',
        'RAPOSOS', 'RIO ACIMA', 'CONFINS', 'SAO JOSE DA LAPA'
    ];

    let azPrimeDirSortMode = 'proximidade'; // 'proximidade' | 'az'
    let azPrimeDirOpenCities = new Set();

    function azPrimeBuildCityGroups() {
        const list = Array.isArray(window.AZIMUTE_PRIME_POSTOS) ? window.AZIMUTE_PRIME_POSTOS : [];
        const groups = new Map();
        list.forEach(p => {
            const rawCity = String(p.cidade || 'OUTROS').trim() || 'OUTROS';
            const key = azPrimeNorm(rawCity);
            if (!groups.has(key)) {
                groups.set(key, { key, label: rawCity, items: [] });
            }
            groups.get(key).items.push(p);
        });
        return Array.from(groups.values());
    }

    function azPrimeSortCityGroups(groups, mode) {
        const curCityNorm = azPrimeNorm(typeof azimuteCurrentCity === 'string' ? azimuteCurrentCity : '');
        const copy = groups.slice();
        if (mode === 'az') {
            copy.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
            return copy;
        }
        // Proximidade: cidade atual primeiro -> RMBH prioritárias -> demais em ordem alfabética
        copy.sort((a, b) => {
            const aCur = curCityNorm && (a.key === curCityNorm || a.key.includes(curCityNorm) || curCityNorm.includes(a.key));
            const bCur = curCityNorm && (b.key === curCityNorm || b.key.includes(curCityNorm) || curCityNorm.includes(b.key));
            if (aCur && !bCur) return -1;
            if (!aCur && bCur) return 1;
            const aIdx = AZ_PRIME_RMBH_PRIORITY.indexOf(a.key.toUpperCase());
            const bIdx = AZ_PRIME_RMBH_PRIORITY.indexOf(b.key.toUpperCase());
            if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
            if (aIdx !== -1) return -1;
            if (bIdx !== -1) return 1;
            return a.label.localeCompare(b.label, 'pt-BR');
        });
        return copy;
    }

    function azRenderPrimeDirectoryList() {
        const listEl = document.getElementById('azPrimeDirList');
        const countEl = document.getElementById('azPrimeDirCount');
        const searchEl = document.getElementById('azPrimeDirSearch');
        if (!listEl) return;

        const q = azPrimeNorm(searchEl ? searchEl.value : '');
        const curCityNorm = azPrimeNorm(typeof azimuteCurrentCity === 'string' ? azimuteCurrentCity : '');
        const curSubNorm = azPrimeNorm(typeof azimuteCurrentSuburb === 'string' ? azimuteCurrentSuburb : '');

        let groups = azPrimeSortCityGroups(azPrimeBuildCityGroups(), azPrimeDirSortMode);

        let totalMatched = 0;
        const filteredGroups = [];
        groups.forEach(g => {
            let items = g.items;
            if (q) {
                const cityMatches = g.key.includes(q);
                items = cityMatches ? g.items : g.items.filter(p => {
                    const hay = azPrimeNorm([p.nomeFantasia, p.razaoSocial, p.bandeira, p.bairro, p.enderecoCompleto, p.cidade].join(' '));
                    return hay.includes(q);
                });
            }
            if (items.length > 0) {
                totalMatched += items.length;
                filteredGroups.push({ key: g.key, label: g.label, items });
            }
        });

        if (countEl) {
            countEl.textContent = `${totalMatched} posto${totalMatched === 1 ? '' : 's'} em ${filteredGroups.length} cidade${filteredGroups.length === 1 ? '' : 's'}`;
        }

        if (!filteredGroups.length) {
            listEl.innerHTML = `<div class="bg-[var(--az-surface)] border border-[rgba(255,255,255,0.07)] rounded-xl p-5 text-center text-xs text-gray-400">Nenhum posto PRIME encontrado para essa busca.</div>`;
            return;
        }

        const autoExpand = q.length >= 2;
        listEl.innerHTML = filteredGroups.map(g => {
            const isCurCity = curCityNorm && (g.key === curCityNorm || g.key.includes(curCityNorm) || curCityNorm.includes(g.key));
            const isOpen = autoExpand || azPrimeDirOpenCities.has(g.key);

            const sortedItems = g.items.slice().sort((a, b) => {
                if (isCurCity && curSubNorm) {
                    const aSub = azPrimeNorm(a.bairro).includes(curSubNorm) ? 0 : 1;
                    const bSub = azPrimeNorm(b.bairro).includes(curSubNorm) ? 0 : 1;
                    if (aSub !== bSub) return aSub - bSub;
                }
                return (a.bairro || '').localeCompare(b.bairro || '', 'pt-BR') || (a.nomeFantasia || '').localeCompare(b.nomeFantasia || '', 'pt-BR');
            });

            const cardsHtml = isOpen ? `<div class="p-3 pt-0 space-y-2 border-t border-[rgba(255,255,255,0.07)]">${sortedItems.map(p => {
                const telDigits = String(p.telefone || '').replace(/\D/g, '');
                const telHref = telDigits.length === 10 && telDigits.startsWith('31') ? `tel:0${telDigits}` : (telDigits ? `tel:${telDigits}` : '');
                return `
                <div class="bg-[var(--az-bg)] p-3 rounded-xl border border-[rgba(255,255,255,0.07)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mt-2">
                    <div class="min-w-0 flex-1 space-y-0.5">
                        <div class="flex flex-wrap items-center gap-1.5">
                            <strong class="text-xs sm:text-sm font-bold text-[#F5F5F5] break-words">${azPrimeEsc(p.nomeFantasia || p.razaoSocial)}</strong>
                            <span class="text-[12px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#1C1C1F] text-[var(--az-text-secondary)] border border-[#C5A869]/40">${azPrimeEsc(p.bandeira || 'PRIME')}</span>
                        </div>
                        <p class="text-xs text-gray-300 break-words">${azPrimeEsc(p.enderecoCompleto)} — ${azPrimeEsc(p.bairro)}</p>
                        <p class="text-[12px] text-gray-400 break-words">
                            ${telHref ? `<a href="${telHref}" class="text-[var(--az-text-secondary)] font-mono font-semibold underline">${azPrimeEsc(p.telefone)}</a>` : `<span>${azPrimeEsc(p.telefone || 'Tel: --')}</span>`}
                            ${p.horarioFuncionamento ? ` • ${azPrimeEsc(p.horarioFuncionamento)}` : ''}
                        </p>
                    </div>
                    <a href="${azPrimeBuildRouteUrl(p)}" target="_blank" class="az-route-btn min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center shrink-0">Rota</a>
                </div>`;
            }).join('')}</div>` : '';

            return `
            <div class="bg-[var(--az-surface)] border ${isCurCity ? 'border-[#C5A869]/60' : 'border-[rgba(255,255,255,0.07)]'} rounded-xl overflow-hidden">
                <button type="button" onclick="window.azTogglePrimeDirCity('${azPrimeEsc(g.key)}')" class="w-full min-h-[50px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#1A1A1E] transition-colors">
                    <div class="min-w-0 flex items-center gap-2">
                        <span class="text-sm font-bold ${isCurCity ? 'text-[var(--az-text-secondary)]' : 'text-[#F5F5F5]'} truncate">${azPrimeEsc(g.label)}</span>
                        ${isCurCity ? `<span class="text-[12px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#C5A869]/15 text-[var(--az-text-secondary)] border border-[#C5A869]/40 shrink-0">Atual</span>` : ''}
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <span class="text-xs font-mono text-[var(--az-text-secondary)]">${g.items.length}</span>
                        <span class="text-xs text-gray-400">${isOpen ? '▲' : '▼'}</span>
                    </div>
                </button>
                ${cardsHtml}
            </div>`;
        }).join('');
    }

    function azTogglePrimeDirCity(cityKey) {
        if (azPrimeDirOpenCities.has(cityKey)) {
            azPrimeDirOpenCities.delete(cityKey);
        } else {
            // modal ready
            azPrimeDirOpenCities.clear();
            azPrimeDirOpenCities.add(cityKey);
        }
        azRenderPrimeDirectoryList();
    }

    function azSetPrimeDirSort(mode) {
        azPrimeDirSortMode = mode === 'az' ? 'az' : 'proximidade';
        const btnProx = document.getElementById('azPrimeSortProxBtn');
        const btnAz = document.getElementById('azPrimeSortAzBtn');
        if (btnProx) {
            btnProx.className = azPrimeDirSortMode === 'proximidade'
                ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-[#C5A869] text-black cursor-pointer'
                : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--az-surface)] text-gray-300 border border-[rgba(255,255,255,0.07)] cursor-pointer';
        }
        if (btnAz) {
            btnAz.className = azPrimeDirSortMode === 'az'
                ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-[#C5A869] text-black cursor-pointer'
                : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--az-surface)] text-gray-300 border border-[rgba(255,255,255,0.07)] cursor-pointer';
        }
        azRenderPrimeDirectoryList();
    }

    function openPrimePostosDirectory() {
        let modal = document.getElementById('azPrimeDirectoryModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'azPrimeDirectoryModal';
            modal.className = 'fixed inset-0 z-[100050] bg-[var(--az-bg)] flex flex-col font-sans max-h-[100dvh] overflow-hidden';
            modal.style.backgroundColor = '#0D0D0D';
            modal.innerHTML = `
                <div class="max-w-3xl w-full mx-auto flex flex-col h-full max-h-[100dvh] p-3 sm:p-4 gap-3 bg-[var(--az-bg)] overflow-hidden">
                    <div class="flex items-center justify-between gap-2 pt-1">
                        <div>
                            <h2 class="text-lg sm:text-xl font-bold text-[var(--az-text-secondary)]">Postos PRIME</h2>
                        </div>
                        <button type="button" onclick="window.closePrimePostosDirectory()" class="w-10 h-10 rounded-xl bg-[var(--az-surface)] border border-[rgba(255,255,255,0.07)] text-gray-300 hover:text-[var(--az-text-secondary)] font-bold text-base flex items-center justify-center cursor-pointer" title="Fechar">✕</button>
                    </div>
                    <div class="space-y-2">
                        <input id="azPrimeDirSearch" type="text" autocomplete="off" placeholder="Buscar por cidade, bairro, nome do posto ou bandeira..." class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[var(--az-surface)] border border-[rgba(255,255,255,0.07)] text-sm text-[var(--az-text-primary)] placeholder-gray-400 focus:outline-none focus:border-[#C5A869]">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-1.5">
                                <button type="button" id="azPrimeSortProxBtn" onclick="window.azSetPrimeDirSort('proximidade')" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#C5A869] text-black cursor-pointer">Proximidade</button>
                                <button type="button" id="azPrimeSortAzBtn" onclick="window.azSetPrimeDirSort('az')" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--az-surface)] text-gray-300 border border-[rgba(255,255,255,0.07)] cursor-pointer">Ordem Alfabética (A–Z)</button>
                            </div>
                            <span id="azPrimeDirCount" class="text-[12px] font-mono text-[var(--az-text-secondary)]">--</span>
                        </div>
                    </div>
                    <div id="azPrimeDirList" class="flex-1 overflow-y-auto space-y-2 pb-6"></div>
                </div>`;
            document.body.appendChild(modal);
            const inp = document.getElementById('azPrimeDirSearch');
            if (inp) {
                let tmr = null;
                inp.addEventListener('input', () => {
                    clearTimeout(tmr);
                    tmr = setTimeout(azRenderPrimeDirectoryList, 120);
                });
            }
        }
        azPrimeDirOpenCities.clear();
        modal.classList.remove('hidden');
        azSetPrimeDirSort(azPrimeDirSortMode);
    }

    function closePrimePostosDirectory() {
        const modal = document.getElementById('azPrimeDirectoryModal');
        if (modal) modal.classList.add('hidden');
    }

    window.azTogglePrimeDirCity = azTogglePrimeDirCity;
    window.azSetPrimeDirSort = azSetPrimeDirSort;
    window.openPrimePostosDirectory = openPrimePostosDirectory;
    window.closePrimePostosDirectory = closePrimePostosDirectory;

    window.azRenderDrawerOrgaosTab = function (container, unitObj) {
        if (!container || !unitObj) return;
        const rawOrgaos = Array.isArray(unitObj.saude_delegacias) ? unitObj.saude_delegacias.slice() : [];
        const rmbhPlantaoMap = {
            'contagem': { tipo: 'Condução / Plantão 24h', nome: 'DRPC / Plantão 24h de Contagem (6ª DP)', endereco: 'Rua Dr. José Américo Cançado Bahia, 1550 - Cidade Industrial, Contagem', telefone: '(31) 3351-2462' },
            'betim': { tipo: 'Condução / Plantão 24h', nome: 'DRPC / Plantão 24h de Betim', endereco: 'Rua Cecília Júlia do Prado, 255 - Centro, Betim', telefone: '197' },
            'ribeirao das neves': { tipo: 'Condução / Plantão 24h', nome: 'DRPC / Plantão 24h de Ribeirão das Neves', endereco: 'Rua Artur José Alves, 10 - Savassi, Ribeirão das Neves', telefone: '197' },
            'ibirite': { tipo: 'Condução / Plantão 24h', nome: 'DRPC / Plantão 24h de Ibirité', endereco: 'Rua Afonso de Matos, 84 - Central Park, Ibirité', telefone: '197' },
            'santa luzia': { tipo: 'Condução / Plantão 24h', nome: 'DRPC / Plantão 24h de Santa Luzia', endereco: 'Rua Baldim, 395 - Rio das Velhas / Frimiza, Santa Luzia', telefone: '197' },
            'vespasiano': { tipo: 'Condução / Plantão 24h', nome: 'DRPC / Plantão 24h de Vespasiano', endereco: 'Av. Portugal, 7 - Centro, Vespasiano', telefone: '197' },
            'sabara': { tipo: 'Condução / Plantão 24h', nome: 'DRPC / Plantão 24h de Sabará', endereco: 'Rua Mestra Ritinha, s/n - Centro, Sabará', telefone: '197' },
            'nova lima': { tipo: 'Condução / Plantão 24h', nome: 'DRPC / Plantão 24h de Nova Lima', endereco: 'Praça Coronel Aristides, 100 - Centro, Nova Lima', telefone: '197' }
        };
        const hasPlantao = rawOrgaos.some(o => /condu[cç][aã]o|plant[aã]o|deplan|ceflan/i.test(String(o.tipo || '') + ' ' + String(o.nome || '')));
        const cityKey = azPrimeNorm(unitObj.cidade || '');
        if (!hasPlantao && rmbhPlantaoMap[cityKey]) {
            rawOrgaos.unshift(rmbhPlantaoMap[cityKey]);
        }

        const plantoes = [];
        const fisicas = [];
        const saude = [];
        rawOrgaos.forEach(o => {
            const t = String(o.tipo || '').toLowerCase();
            if (/sa[úu]de|upa|hospital|trauma|refer[êe]ncia/.test(t)) {
                saude.push(o);
            } else if (/f[ií]sica|distrital|expediente|n[aã]o recebe/.test(t)) {
                fisicas.push(o);
            } else {
                plantoes.push(o);
            }
        });

        const renderCard = (o, isPlantao) => {
            const mapsQ = encodeURIComponent([o.nome, o.endereco].filter(Boolean).join(' '));
            const telRaw = String(o.telefone || '').trim();
            const telDigits = telRaw.replace(/\D/g, '');
            const telHref = telDigits.length === 10 && telDigits.startsWith('31') ? `tel:0${telDigits}` : (telDigits ? `tel:${telDigits}` : '');
            const badgeCls = isPlantao
                ? 'text-[12px] bg-pmmg-khakiBadge text-[var(--az-text-secondary)] font-bold px-2 py-0.5 rounded uppercase border border-[#C5A869]/40'
                : 'text-[12px] bg-[#1C1C1F] text-gray-300 font-bold px-2 py-0.5 rounded uppercase';
            const cardCls = isPlantao
                ? 'bg-[var(--az-surface)] p-4 rounded-xl border border-[#C5A869]/60 flex justify-between items-start gap-3'
                : 'bg-[var(--az-surface)] p-4 rounded-xl border border-[rgba(255,255,255,0.07)] flex justify-between items-start gap-3';
            return `
            <div class="${cardCls}">
                <div class="min-w-0 flex-1 space-y-1">
                    <span class="${badgeCls} inline-block">${azPrimeEsc(o.tipo)}</span>
                    <h4 class="text-base font-bold text-[var(--az-text-primary)]">${azPrimeEsc(o.nome)}</h4>
                    <p class="text-xs text-gray-300">${azPrimeEsc(o.endereco)}</p>
                    <p class="text-xs font-mono text-[var(--az-text-secondary)]">${telHref ? `<a href="${telHref}" class="underline">${azPrimeEsc(telRaw)}</a>` : azPrimeEsc(telRaw || '--')}</p>
                </div>
                <a href="https://www.google.com/maps/search/?api=1&query=${mapsQ}" target="_blank" class="px-3 py-1.5 bg-[var(--az-bg)] text-pmmg-khaki border border-[rgba(255,255,255,0.07)] rounded text-xs font-bold shrink-0">Mapa</a>
            </div>`;
        };

        const sections = [];
        if (plantoes.length) {
            sections.push(`<div class="space-y-2.5"><h4 class="text-xs font-bold uppercase tracking-wider text-[var(--az-text-secondary)]">Condução / Registro (Plantão 24h / CEFLAN)</h4>${plantoes.map(o => renderCard(o, true)).join('')}</div>`);
        }
        if (fisicas.length) {
            sections.push(`<div class="space-y-2.5"><h4 class="text-xs font-bold uppercase tracking-wider text-gray-300">Delegacia Física na Área (Expediente / Investigação)</h4>${fisicas.map(o => renderCard(o, false)).join('')}</div>`);
        }
        if (saude.length) {
            sections.push(`<div class="space-y-2.5"><h4 class="text-xs font-bold uppercase tracking-wider text-gray-300">Rede de Urgência e Saúde</h4>${saude.map(o => renderCard(o, false)).join('')}</div>`);
        }

        container.innerHTML = sections.length ? `<div class="space-y-5">${sections.join('')}</div>` : `
            <div class="bg-[var(--az-surface)] p-5 rounded-xl border border-[rgba(255,255,255,0.07)]">
                <h4 class="text-base font-bold text-[var(--az-text-primary)]">UPAs, Hospitais e CEFLAN (${azPrimeEsc(unitObj.nome)})</h4>
                <p class="text-xs text-gray-400 mt-1">Nenhuma unidade cadastrada ainda de saúde e delegacias desta unidade.</p>
            </div>`;
    };

    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', () => {
            azUpdateHomePrimeFuelCard(typeof azimuteCurrentCity === 'string' ? azimuteCurrentCity : '', typeof azimuteCurrentSuburb === 'string' ? azimuteCurrentSuburb : '');
        });
    }
})();
window.clear16NotepadContent=function(){const t=document.getElementById('notepad16');if(t){t.value='';localStorage.removeItem('pmmg_16bpm_notepad');}};
function azInfoModal(){let m=document.getElementById('azQuickTelemetryQthModal');if(!m){m=document.createElement('div');m.id='azQuickTelemetryQthModal';m.className='hidden fixed inset-0 z-[100090] bg-black/80 flex items-center justify-center p-3';m.innerHTML='<div class="bg-[#121212] border-2 border-[#C5A869] rounded-2xl max-w-md w-full p-4 space-y-3 text-[var(--az-text-primary)] font-mono"><div class="flex justify-between items-center border-b border-[#C5A869]/40 pb-2"><h3 id="azQuickModalTitle" class="text-sm font-extrabold text-[var(--az-text-secondary)]"></h3><button type="button" onclick="document.getElementById(\'azQuickTelemetryQthModal\').classList.add(\'hidden\')" class="w-9 h-9 rounded-lg bg-[var(--az-bg)] border border-[#C5A869] text-[var(--az-text-secondary)] font-bold">X</button></div><div id="azQuickModalBody" class="space-y-2 text-xs"></div></div>';document.body.appendChild(m);}return m;}
window.azRefreshGpsTelemetryNow=function(){if(typeof navigator==='undefined'||!navigator.geolocation||typeof navigator.geolocation.getCurrentPosition!=='function')return;navigator.geolocation.getCurrentPosition(function(pos){if(!pos||!pos.coords)return;const c=pos.coords;const snap={lat:c.latitude,lon:c.longitude,lng:c.longitude,latitude:c.latitude,longitude:c.longitude,accuracy:c.accuracy,altitude:c.altitude,speed:c.speed,heading:c.heading,ts:Date.now()};window.lastKnownPosition=snap;if(window.AzRuntime&&window.AzRuntime.telemetry){window.AzRuntime.telemetry.gps=snap;}if(typeof window.azimuteHandleGpsPosition==='function'){try{window.azimuteHandleGpsPosition(pos);}catch(_){}}else if(typeof window.updateQthDisplay==='function'){try{window.updateQthDisplay(c.latitude,c.longitude,c.accuracy);}catch(_){}}const m=document.getElementById('azQuickTelemetryQthModal');if(m&&!m.classList.contains('hidden')&&typeof window.openGpsTelemetryModal==='function'){window.openGpsTelemetryModal(true);}},function(){},{enableHighAccuracy:true,timeout:8000,maximumAge:0});};
window.openGpsTelemetryModal=function(skipRefresh){if(!skipRefresh&&typeof window.azRefreshGpsTelemetryNow==='function'){window.azRefreshGpsTelemetryNow();}const m=azInfoModal(),p=(window.AzRuntime&&window.AzRuntime.telemetry&&window.AzRuntime.telemetry.gps)||window.lastKnownPosition||{};const lat=Number(p.lat??p.latitude),lon=Number(p.lon??p.lng??p.longitude);const cs=Number.isFinite(lat)&&Number.isFinite(lon)?lat.toFixed(6)+', '+lon.toFixed(6):'Aguardando GPS...';document.getElementById('azQuickModalTitle').textContent='TELEMETRIA GPS';document.getElementById('azQuickModalBody').innerHTML='<div class="grid grid-cols-2 gap-2"><div class="bg-[var(--az-bg)] p-2.5 rounded-xl border border-[rgba(255,255,255,0.07)]"><span class="text-[12px] text-gray-400 block">PRECISÃO</span><strong class="text-[#4ADE80]">'+(p.accuracy!=null?Math.round(p.accuracy)+' m':'--')+'</strong></div><div class="bg-[var(--az-bg)] p-2.5 rounded-xl border border-[rgba(255,255,255,0.07)]"><span class="text-[12px] text-gray-400 block">VELOCIDADE</span><strong>'+(p.speed!=null?(p.speed*3.6).toFixed(1)+' km/h':'0 km/h')+'</strong></div><div class="bg-[var(--az-bg)] p-2.5 rounded-xl border border-[rgba(255,255,255,0.07)]"><span class="text-[12px] text-gray-400 block">ALTITUDE</span><strong>'+(p.altitude!=null?Math.round(p.altitude)+' m':'--')+'</strong></div><div class="bg-[var(--az-bg)] p-2.5 rounded-xl border border-[rgba(255,255,255,0.07)]"><span class="text-[12px] text-gray-400 block">RUMO</span><strong class="text-[var(--az-text-secondary)]">'+(p.heading!=null?Math.round(p.heading)+'°':'--')+'</strong></div></div><div class="bg-[var(--az-bg)] p-2.5 rounded-xl border border-[rgba(255,255,255,0.07)]"><span class="text-[12px] text-gray-400 block">COORDENADAS</span><strong>'+cs+'</strong></div><div class="flex gap-2"><button type="button" onclick="window.azRefreshGpsTelemetryNow&&window.azRefreshGpsTelemetryNow()" class="flex-1 py-2.5 rounded-xl bg-[var(--az-surface)] border border-[#C5A869] text-[var(--az-text-secondary)] font-extrabold">ATUALIZAR GPS</button><button type="button" onclick="document.getElementById(\'azQuickTelemetryQthModal\').classList.add(\'hidden\');window.showView&&window.showView(\'gps\')" class="flex-1 py-2.5 rounded-xl bg-[#C5A869] text-black font-extrabold">ABRIR MAPA</button></div>';m.classList.remove('hidden');};
window.openCurrentQthDetailsModal=function(){const m=azInfoModal();const q=(document.getElementById('statusBarQth')&&document.getElementById('statusBarQth').textContent||'').trim();const r=(document.getElementById('statusBarRedeText')&&document.getElementById('statusBarRedeText').textContent||'').trim();const n=q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');let rpm='1ª RPM',bpm=r||'16º BPM',cia='Consultar Cia',dep='DEPLAN / CEFLAN da área';if(['santa tereza','floresta','sagrada familia','horto','lagoinha','concordia','cachoeirinha','renascenca'].some(b=>n.includes(b))){bpm='16º BPM';cia='20ª Cia PM';dep='DEPLAN 1 (R. Pouso Alegre, 417)';}else if(['sao paulo','santa cruz','ipiranga','goiania','uniao','palmares','ouro minas'].some(b=>n.includes(b))){bpm='16º BPM';cia='22ª Cia PM';dep='DEPLAN 1 (R. Pouso Alegre, 417)';}else if(['santa ines','cidade nova','boa vista','sao geraldo','nova vista','vera cruz','mariano de abreu'].some(b=>n.includes(b))){bpm='16º BPM';cia='23ª Cia PM';dep='DEPLAN 1 (R. Pouso Alegre, 417)';}else if(['sao gabriel','nazare','jardim vitoria','ribeiro de abreu','paulo vi','capitao eduardo','belmonte'].some(b=>n.includes(b))){bpm='16º BPM';cia='24ª Cia PM';dep='DEPLAN 1 (R. Pouso Alegre, 417)';}document.getElementById('azQuickModalTitle').textContent='DADOS DO QTH ATUAL';document.getElementById('azQuickModalBody').innerHTML='<div class="bg-[var(--az-bg)] p-3 rounded-xl border border-[#C5A869]/50 space-y-1"><div>RPM: <strong class="text-[var(--az-text-secondary)]">'+rpm+'</strong></div><div>BPM: <strong>'+bpm+'</strong></div><div>CIA: <strong class="text-[#4ADE80]">'+cia+'</strong></div><div>QTH: <strong>'+(q||'--')+'</strong></div><div>DEPLAN: <strong class="text-[var(--az-text-secondary)]">'+dep+'</strong></div></div><div class="flex gap-2"><button type="button" onclick="window.copyCurrentQth&&window.copyCurrentQth()" class="flex-1 py-2.5 rounded-xl bg-[#C5A869] text-black font-extrabold">COPIAR QTH</button><button type="button" onclick="document.getElementById(\'azQuickTelemetryQthModal\').classList.add(\'hidden\');window.showView&&window.showView(\'16bpm\')" class="flex-1 py-2.5 rounded-xl bg-[var(--az-bg)] border border-[#C5A869] text-[var(--az-text-secondary)] font-bold">16º BPM</button></div>';m.classList.remove('hidden');};