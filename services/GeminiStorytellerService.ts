
import { GoogleGenAI, GenerateContentResponse, HarmCategory, HarmBlockThreshold } from '@google/genai';
import { WorldCreationState, GameState, GameTurn, NPCUpdate, CharacterStatUpdate, NPC, Skill, LustModeFlavor, NpcMindset, DestinyCompassMode, StatChanges, CharacterStats, EntityTarget } from '../types';
import * as schemas from './gemini/schemas';
import * as client from './gemini/client';
import * as prompts from './prompt-engineering/corePrompts';
import { getPerspectiveRules } from './prompt-engineering/perspectiveRules';
import { getDestinyCompassRules } from './prompt-engineering/destinyCompassRules';
import { getSituationalRules } from './prompt-engineering/situationalRules';
import { getFlowOfDestinyRules } from './prompt-engineering/flowOfDestinyRules';

// --- CORE LOGIC ---

export async function generateCreativeContent(
    baseText: string,
    request: string,
    journalText: string,
    geminiService: GoogleGenAI,
    isNsfw: boolean
): Promise<GenerateContentResponse> {
    const prompt = prompts.CREATIVE_CONTENT_PROMPT
        .replace('{JOURNAL_PLACEHOLDER}', journalText || "Chưa có lịch sử.")
        .replace('{BASE_TEXT_PLACEHOLDER}', baseText || "Không có văn bản nền.")
        .replace('{REQUEST_PLACEHOLDER}', request);

    const response = await geminiService.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
            safetySettings: isNsfw ? [
                { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
            ] : undefined,
            // No maxOutputTokens to allow for long responses, as requested.
        },
    });

     if (!response.text) {
         const errorDetails = response.candidates?.[0]?.finishReason || JSON.stringify(response);
         console.error("API Error: No text in response. Details:", errorDetails);
         throw new Error(`AI không trả về nội dung văn bản. Lý do: ${errorDetails}`);
    }
    return response;
}


export async function generateSkillFromUserInput(
    name: string,
    description: string,
    worldContext: WorldCreationState,
    geminiService: GoogleGenAI
): Promise<Skill> {
    const prompt = prompts.SKILL_GENERATOR_FROM_USER_PROMPT
        .replace('{WORLD_CONTEXT_PLACEHOLDER}', worldContext.description)
        .replace('{SKILL_NAME_PLACEHOLDER}', name)
        .replace('{SKILL_DESCRIPTION_PLACEHOLDER}', description);

    const result = await client.callJsonAI(prompt, schemas.skillSchema, geminiService, worldContext.isNsfw);
    const skill = client.parseAndValidateJsonResponse(result.text);

    // Ensure the name matches the user's input, as the AI might change it slightly.
    skill.name = name;

    return skill as Skill;
}


export async function generateSkillFromStat(
    statName: string, 
    worldContext: WorldCreationState, 
    geminiService: GoogleGenAI
): Promise<Skill> {
    const prompt = prompts.SKILL_GENERATOR_PROMPT
        .replace('{WORLD_CONTEXT_PLACEHOLDER}', worldContext.description)
        .replace('{STAT_NAME_PLACEHOLDER}', statName);
    
    const result = await client.callJsonAI(prompt, schemas.skillSchema, geminiService, worldContext.isNsfw);
    const skill = client.parseAndValidateJsonResponse(result.text);

    // Ensure the name matches, sometimes AI might change it slightly
    skill.name = statName;

    return skill as Skill;
}

export async function initializeStory(worldState: WorldCreationState, geminiService: GoogleGenAI): Promise<{
    initialTurn: GameTurn;
    initialPlayerStatChanges: StatChanges;
    initialNpcUpdates: NPCUpdate[];
    initialPlayerSkills: Skill[];
    plotChronicle: string;
    presentNpcIds: string[];
    summaryText: string;
}> {
    const { genre, description, character, isNsfw, narrativePerspective } = worldState;
    const charGender = character.gender === 'Tự định nghĩa' ? character.customGender : character.gender;

    const finalNarrativePerspective = narrativePerspective || 'Nhãn Quan Toàn Tri';
    const perspectiveRules = getPerspectiveRules(finalNarrativePerspective);
    const destinyCompassRules = getDestinyCompassRules('NORMAL');
    const systemPromptWithPerspective = prompts.CORE_LOGIC_SYSTEM_PROMPT
      .replace('{PERSPECTIVE_RULES_PLACEHOLDER}', perspectiveRules)
      .replace('{DESTINY_COMPASS_RULES_PLACEHOLDER}', destinyCompassRules)
      .replace('{FLOW_OF_DESTINY_RULES_PLACEHOLDER}', '') // No flow of destiny for the first turn
      .replace('{SITUATIONAL_RULES_PLACEHOLDER}', '') // No situational rules for the first turn
      .replace('{EXPIRED_STATUS_RULES_PLACEHOLDER}', ''); // No expired statuses for the first turn

    // --- Request 1: Core Logic (JSON) ---
    const corePrompt = `${systemPromptWithPerspective}\n\n**QUY TẮC SÁNG TẠO NHÂN VẬT (CỰC KỲ QUAN TRỌNG):**
Nếu dữ liệu về Nhân vật Chính (tên, tiểu sử, kỹ năng, tính cách) không được cung cấp hoặc để trống, bạn BẮT BUỘC phải:
1.  **Sáng tạo Toàn diện:** Tự sáng tạo ra một nhân vật chính hoàn chỉnh (Tên, Giới tính, Tính cách, Tiểu sử, Kỹ năng khởi đầu) phù hợp một cách logic và sâu sắc với bối cảnh thế giới đã cho.
2.  **Sử dụng Dữ liệu Sáng tạo:** Sử dụng chính nhân vật bạn vừa tạo làm nền tảng để thực hiện tất cả các yêu cầu tiếp theo (viết truyện, tạo chỉ số, phân tích kỹ năng...).

**YÊU CẦU BẮT ĐẦU GAME:**
Dựa trên bối cảnh thế giới và tiểu sử nhân vật được cung cấp, hãy bắt đầu trò chơi.

**1. Viết đoạn mở đầu câu chuyện (cho trường 'storyText'):**
- **Giới thiệu bối cảnh:** Khéo léo giới thiệu thế giới và tình hình hiện tại.
- **Giới thiệu nhân vật:** Lồng ghép nhân vật (do bạn tạo ra nếu cần) vào bối cảnh một cách tự nhiên.
- **Thiết lập tình huống:** Tạo ra một sự kiện hoặc một "cú hích" ban đầu.
- **Giọng văn:** Hấp dẫn, tạo sự tò mò.

**2. Tạo dữ liệu game:**
- Tạo 8 lựa chọn hành động tiếp theo (cho trường 'choices').
- Thiết lập các chỉ số ban đầu cho người chơi và NPC (cho 'playerStatChanges.statsToUpdate' và 'npcUpdates.payload.statsChanges.statsToUpdate'). Để trống các mảng 'statsToDelete'.
- Tóm tắt lại nội dung bạn vừa viết trong 'storyText' thành một câu duy nhất cho trường 'summaryText'.

**3. Phân tích và cấu trúc hóa kỹ năng (cho trường 'playerSkills'):**
- Đọc kỹ chuỗi văn bản trong 'Kỹ năng khởi đầu' (do bạn tạo ra nếu cần).
- Phân tích nó để xác định các bộ kỹ năng và các chiêu thức riêng lẻ bên trong.
- Chuyển đổi thông tin này thành một cấu trúc JSON theo 'playerSkills' schema. Mỗi chiêu thức phải có mô tả rõ ràng về tác dụng và hậu quả.

**DỮ LIỆU ĐẦU VÀO (NỀN TẢNG THẾ GIỚI):**
- **Thế giới:**
  - Thể loại: ${genre}
  - Mô tả chi tiết: ${description}
- **Nhân vật Chính (Có thể trống):**
  - Tên: ${character.name}
  - Giới tính: ${charGender}
  - Tính cách: ${character.personality}
  - Tiểu sử: ${character.biography}
  - Kỹ năng khởi đầu (văn bản): ${character.skills || "Không có"}
`;
    
    // For initialization, we require 'playerSkills'
    const initSchema = { 
        ...schemas.coreLogicSchema,
        required: [...schemas.coreLogicSchema.required, 'playerSkills']
    };
    
    const coreResult = await client.callJsonAI(corePrompt, initSchema, geminiService, isNsfw);
    const coreResponse = client.parseAndValidateJsonResponse(coreResult.text);
    const presentNpcIds = coreResponse.presentNpcIds || [];
    const coreTokens = coreResult.usageMetadata?.totalTokenCount || 0;
    const summaryText = coreResponse.summaryText || "Bắt đầu câu chuyện.";
    
    let npcUpdates: NPCUpdate[] = coreResponse.npcUpdates || [];
    let creativeTokens = 0;

    // --- Request 2: Creative Text (Plain Text) ---
    const npcsForCreativeUpdate: { id: string, name?: string, currentSummary: string }[] = [];
    (coreResponse.npcUpdates || []).forEach((update: NPCUpdate) => {
        if (presentNpcIds.includes(update.id) && update.action === 'CREATE' && update.payload) {
             npcsForCreativeUpdate.push({
                id: update.id,
                name: update.payload.name,
                currentSummary: "Vừa xuất hiện."
            });
        }
    });


    if (npcsForCreativeUpdate.length > 0) {
        const creativePrompt = `${prompts.CREATIVE_TEXT_SYSTEM_PROMPT}\n\n**Bối cảnh:**\n${coreResponse.storyText}\n\n**Danh sách NPC cần xử lý:**\n${npcsForCreativeUpdate.map(npc => `- ${npc.name} (id: ${npc.id}, tóm tắt cũ: "${npc.currentSummary}")`).join('\n')}\n\nHãy tạo 'status' và 'lastInteractionSummary' cho các NPC trên.`;
        
        const creativeResult = await client.callCreativeTextAI(creativePrompt, geminiService, isNsfw);
        creativeTokens = creativeResult.usageMetadata?.totalTokenCount || 0;

        const creativeData = client.parseNpcCreativeText(creativeResult.text);

        // Merge creative text data into npcUpdates
        npcUpdates = npcUpdates.map(update => {
            const data = creativeData.get(update.id);
            if (data && update.payload) {
                return { ...update, payload: { ...update.payload, ...data } };
            }
            return update;
        });
    }

    const initialTurn: GameTurn = { 
        playerAction: null, 
        storyText: coreResponse.storyText, 
        choices: coreResponse.choices,
        tokenCount: coreTokens + creativeTokens,
        omniscientInterlude: coreResponse.omniscientInterlude,
    };
    
    return { 
        initialTurn, 
        initialPlayerStatChanges: coreResponse.playerStatChanges || { statsToUpdate: [], statsToDelete: [] }, 
        initialNpcUpdates: npcUpdates,
        initialPlayerSkills: coreResponse.playerSkills || [],
        plotChronicle: "", // Initialize empty chronicle
        presentNpcIds,
        summaryText
    };
}

export async function continueStory(
    gameState: GameState, 
    choice: string, 
    geminiService: GoogleGenAI, 
    isLogicModeOn: boolean, 
    lustModeFlavor: LustModeFlavor | null, 
    npcMindset: NpcMindset, 
    isConscienceModeOn: boolean, 
    isStrictInterpretationOn: boolean, 
    destinyCompassMode: DestinyCompassMode,
    expiredPlayerStatNames: string[],
    expiredNpcStatNames: Map<string, string[]>,
    isRewrite: boolean,
    shouldTriggerWorldTurn: boolean,
    isCorrection: boolean
): Promise<{
    newTurn: GameTurn;
    playerStatChanges: StatChanges;
    npcUpdates: NPCUpdate[];
    newlyAcquiredSkill?: Skill;
    newPlotChronicle: string;
    presentNpcIds: string[];
    summaryText: string;
}> {
    const recentHistory = gameState.history.slice(-10).map(turn => 
        `${turn.playerAction ? `Người chơi đã chọn: "${turn.playerAction}"` : 'Bắt đầu câu chuyện.'}\nKết quả: ${turn.storyText}`
    ).join('\n\n---\n\n');

    const { character, description, genre, narrativePerspective } = gameState.worldContext;

    const perspectiveRules = getPerspectiveRules(narrativePerspective);
    const destinyCompassRules = getDestinyCompassRules(destinyCompassMode);
    const flowOfDestinyRules = getFlowOfDestinyRules(shouldTriggerWorldTurn, choice);

    let rewriteRule = '';
    if (isRewrite) {
        rewriteRule = `
**MỆNH LỆNH VIẾT LẠI (GHI ĐÈ TỐI CAO):**
Đây là một yêu cầu "Viết Lại Lượt Này". Bạn BẮT BUỘC phải quên đi kết quả đã tạo ra trước đó cho hành động này. Nhiệm vụ của bạn là sáng tạo ra một diễn biến **hoàn toàn mới và khác biệt**, mang lại một kết quả bất ngờ. KHÔNG lặp lại ý tưởng cũ.
`;
    }

    const situationalRules = getSituationalRules(
        choice,
        isConscienceModeOn,
        lustModeFlavor,
        isStrictInterpretationOn,
        isLogicModeOn,
        npcMindset,
        isCorrection
    );

    // --- Build Expired Status Sync Rule ---
    let expiredStatusRule = '';
    const hasExpiredPlayerStats = expiredPlayerStatNames.length > 0;
    const hasExpiredNpcStats = expiredNpcStatNames.size > 0;

    if (hasExpiredPlayerStats || hasExpiredNpcStats) {
        let statusListString = '';
        if (hasExpiredPlayerStats) {
            statusListString += `\n- Người chơi: ${expiredPlayerStatNames.join(', ')}.`;
        }
        
        expiredNpcStatNames.forEach((statNames, npcId) => {
            const npcName = gameState.npcs.find(n => n.id === npcId)?.name || npcId;
            statusListString += `\n- ${npcName} (${npcId}): ${statNames.join(', ')}.`;
        });
        
        if (statusListString) {
            expiredStatusRule = prompts.EXPIRED_STATUS_SYNC_RULE_TEMPLATE.replace('{STATUS_LIST_PLACEHOLDER}', statusListString);
        }
    }
    
    const systemPromptWithModes = prompts.CORE_LOGIC_SYSTEM_PROMPT
      .replace('{PERSPECTIVE_RULES_PLACEHOLDER}', perspectiveRules)
      .replace('{DESTINY_COMPASS_RULES_PLACEHOLDER}', destinyCompassRules)
      .replace('{FLOW_OF_DESTINY_RULES_PLACEHOLDER}', flowOfDestinyRules)
      .replace('{SITUATIONAL_RULES_PLACEHOLDER}', rewriteRule + situationalRules)
      .replace('{EXPIRED_STATUS_RULES_PLACEHOLDER}', expiredStatusRule);
    
    const continueSchema = {
        type: 'OBJECT',
        properties: (({ playerSkills, ...rest }) => rest)(schemas.coreLogicSchema.properties),
        required: schemas.coreLogicSchema.required.filter(p => p !== 'playerSkills')
    };

    const worldFoundation = `
- Thể loại: ${genre}
- Mô tả thế giới: ${description}
- Nhân vật chính: ${JSON.stringify(character)}
`;
    
    const recentChronicle = gameState.chronicleHistory
        .slice(-3)
        .map(entry => `Lượt ${entry.turnNumber} (${entry.timestamp}): ${entry.summary}`)
        .join('\n');
    const chronicleContext = recentChronicle || "Chưa có biên niên ký.";

    // --- Request 1: Core Logic (JSON) ---
    const corePrompt = `${systemPromptWithModes}\n\n**--- TẦNG 1: NỀN TẢNG THẾ GIỚI (BẤT BIẾN) ---**
${worldFoundation}\n\n**--- TẦNG 2: BIÊN NIÊN SỬ CỐT TRUYỆN (SỰ KIỆN LỚN ĐÃ XẢY RA) ---**
${gameState.plotChronicle || "Chưa có sự kiện quan trọng nào được ghi nhận."}\n\n**--- TẦNG 3: BỐI CẢNH GẦN NHẤT ---**
- **BIÊN NIÊN KÝ TỨC THỜI (3 LƯỢT GẦN NHẤT):**
${chronicleContext}
- **Các sự kiện 10 lượt gần nhất:**
${recentHistory}
- **Dữ liệu nhân vật và kỹ năng (đã rút gọn):** ${JSON.stringify({ playerStats: gameState.playerStats, npcs: gameState.npcs, playerSkills: gameState.playerSkills })}\n\n**Hành động mới nhất của người chơi là: "${choice}".**

**YÊU CẦU CUỐI CÙNG (NGHIÊM NGẶT):**
Hành động của người chơi là **sự kiện hiện tại duy nhất**. Dựa vào đó và 3 tầng ký ức, hãy viết một **đoạn truyện hoàn toàn mới** mô tả **kết quả trực tiếp** của hành động này. Tuân thủ **QUY TẮC VÀNG**: KHÔNG tóm tắt, KHÔNG lặp lại, KHÔNG viết lại bất kỳ sự kiện nào từ lượt trước. Sau đó, tạo 8 lựa chọn mới, cập nhật dữ liệu logic (chỉ số, NPC) của game, và tóm tắt lại kết quả vào trường 'summaryText'. KHÔNG trả về trường 'playerSkills' trong lượt này.`;

    const coreResult = await client.callJsonAI(corePrompt, continueSchema, geminiService, gameState.worldContext.isNsfw);
    const coreResponse = client.parseAndValidateJsonResponse(coreResult.text);
    const presentNpcIds = coreResponse.presentNpcIds || [];
    const coreTokens = coreResult.usageMetadata?.totalTokenCount || 0;
    const summaryText = coreResponse.summaryText || "Hành động được thực hiện.";
    
    let npcUpdates: NPCUpdate[] = coreResponse.npcUpdates || [];
    let creativeTokens = 0;
    let chronicleTokens = 0;

    // --- Request 2: Creative Text (Plain Text) ---
    const npcsForCreativeUpdate: { id: string; name: string; currentSummary: string }[] = [];
    const existingNpcMap = new Map(gameState.npcs.map(n => [n.id, n]));

    presentNpcIds.forEach(id => {
        const existingNpc = existingNpcMap.get(id);
        if (existingNpc) {
            // It's an old NPC.
            npcsForCreativeUpdate.push({
                id: id,
                name: existingNpc.name,
                currentSummary: existingNpc.lastInteractionSummary || 'Chưa có tương tác.'
            });
        } else {
            // It's a new NPC. We need to find its name from the CREATE action in npcUpdates.
            const newNpcInfo = (coreResponse.npcUpdates || []).find(u => u.id === id && u.action === 'CREATE');
            if (newNpcInfo && newNpcInfo.payload?.name) {
                npcsForCreativeUpdate.push({
                    id: id,
                    name: newNpcInfo.payload.name,
                    currentSummary: 'Vừa xuất hiện.' // Default summary for a new character
                });
            }
        }
    });

    if (npcsForCreativeUpdate.length > 0) {
        const creativePrompt = `${prompts.CREATIVE_TEXT_SYSTEM_PROMPT}\n\n**Bối cảnh:**\n${coreResponse.storyText}\n\n**Hành động của người chơi:** "${choice}"\n\n**Danh sách NPC cần xử lý:**\n${npcsForCreativeUpdate.map(npc => `- ${npc.name} (id: ${npc.id}, tóm tắt cũ: "${npc.currentSummary}")`).join('\n')}\n\nHãy tạo 'status' và 'lastInteractionSummary' cho các NPC trên.`;
        
        const creativeResult = await client.callCreativeTextAI(creativePrompt, geminiService, gameState.worldContext.isNsfw);
        creativeTokens = creativeResult.usageMetadata?.totalTokenCount || 0;

        const creativeData = client.parseNpcCreativeText(creativeResult.text);

        // Merge creative text data into the original npcUpdates from the core AI.
        npcUpdates = npcUpdates.map(update => {
            const data = creativeData.get(update.id);
            // Only apply to CREATE or UPDATE actions that have a payload
            if (data && update.payload && (update.action === 'CREATE' || update.action === 'UPDATE')) {
                return { 
                    ...update, 
                    payload: { 
                        ...update.payload, 
                        ...data 
                    } 
                };
            }
            return update;
        });
    }


    const newTurn: GameTurn = { 
        playerAction: choice,
        storyText: coreResponse.storyText, 
        choices: coreResponse.choices,
        tokenCount: 0, // Will be updated later
        omniscientInterlude: coreResponse.omniscientInterlude,
    };

    // --- Request 3: Chronicle Summarizer (Text) ---
    let newPlotChronicle = gameState.plotChronicle;
    const newHistory = [...gameState.history, newTurn];

    if (newHistory.length > 0 && newHistory.length % 5 === 0) {
        const turnsToSummarize = newHistory.slice(-5);
        const summarizerContent = turnsToSummarize.map(turn => 
            `${turn.playerAction ? `Hành động: "${turn.playerAction}"` : 'Bắt đầu.'}\nKết quả: ${turn.storyText}`
        ).join('\n\n---\n\n');
        
        const summarizerPrompt = `${prompts.CHRONICLE_SUMMARIZER_PROMPT}\n\n**DIỄN BIẾN CẦN TÓM TẮT:**\n${summarizerContent}`;

        const summarizerResult = await client.callCreativeTextAI(summarizerPrompt, geminiService, gameState.worldContext.isNsfw);
        chronicleTokens = summarizerResult.usageMetadata?.totalTokenCount || 0;
        
        const summaryChunk = summarizerResult.text;
        newPlotChronicle = (newPlotChronicle ? newPlotChronicle + "\n\n" : "") + summaryChunk;
    }

    newTurn.tokenCount = coreTokens + creativeTokens + chronicleTokens;

    return { 
        newTurn, 
        playerStatChanges: coreResponse.playerStatChanges || { statsToUpdate: [], statsToDelete: [] }, 
        npcUpdates,
        newlyAcquiredSkill: coreResponse.newlyAcquiredSkill,
        newPlotChronicle,
        presentNpcIds,
        summaryText
    };
}


export async function refineEntityStats(
    stats: CharacterStats, 
    worldContext: WorldCreationState, 
    geminiService: GoogleGenAI
): Promise<StatChanges> {
    const prompt = prompts.STAT_REFINEMENT_SYSTEM_PROMPT
        .replace('{STATS_JSON_PLACEHOLDER}', JSON.stringify(stats, null, 2));

    const result = await client.callJsonAI(prompt, schemas.statChangesSchema, geminiService, worldContext.isNsfw);
    const statChanges = client.parseAndValidateJsonResponse(result.text);

    return statChanges as StatChanges;
}

export async function reconstructEntity(
    gameState: GameState,
    target: EntityTarget,
    directive: string,
    newPersonality: string | undefined,
    geminiService: GoogleGenAI,
): Promise<StatChanges> {

    const targetIsPlayer = target === 'PLAYER';
    const targetNpc = !targetIsPlayer ? gameState.npcs.find(npc => npc.id === target) : null;

    if (!targetIsPlayer && !targetNpc) {
        throw new Error(`Invalid target for reconstruction: ${target}`);
    }

    let coreInfo = '';
    let oldStats: CharacterStats = {};
    if (targetIsPlayer) {
        coreInfo = `
- **Loại:** Nhân vật chính (PC)
- **Tên:** ${gameState.worldContext.character.name}
- **Giới tính:** ${gameState.worldContext.character.gender === 'Tự định nghĩa' ? gameState.worldContext.character.customGender : gameState.worldContext.character.gender}
- **Tính cách:** ${gameState.worldContext.character.personality}
- **Tiểu sử:** ${gameState.worldContext.character.biography}
- **Kỹ năng gốc:** ${gameState.worldContext.character.skills}
`;
        oldStats = gameState.playerStats;
    } else if (targetNpc) {
        let personalityLine = `- **Tính cách GỐC (Dùng làm nền tảng):** ${targetNpc.personality}`;
        if (newPersonality && newPersonality.trim()) {
            personalityLine = `- **Tính cách MỚI (Dùng làm nền tảng chính):** ${newPersonality}`;
        }
        
        coreInfo = `
- **Loại:** Nhân vật phụ (NPC)
- **ID:** ${targetNpc.id}
- **Tên:** ${targetNpc.name}
- **Giới tính:** ${targetNpc.gender}
${personalityLine}
- **Mối quan hệ gốc (Bất biến):** ${targetNpc.relationship}
`;
        oldStats = targetNpc.stats || {};
    }
    
    const oldStatNames = Object.keys(oldStats);

    const prompt = prompts.ENTITY_RECONSTRUCTION_SYSTEM_PROMPT
        .replace('{ENTITY_CORE_INFO_PLACEHOLDER}', coreInfo)
        .replace('{PLOT_CHRONICLE_PLACEHOLDER}', gameState.plotChronicle || "Chưa có sự kiện quan trọng nào được ghi nhận.")
        .replace('{OLD_STATS_LIST_PLACEHOLDER}', JSON.stringify(oldStatNames))
        .replace('{USER_DIRECTIVE_PLACEHOLDER}', directive || "Không có chỉ thị. Hãy tự động dọn dẹp và làm mới nhân vật.");

    const result = await client.callJsonAI(prompt, schemas.statChangesSchema, geminiService, gameState.worldContext.isNsfw);
    const statChanges = client.parseAndValidateJsonResponse(result.text);

    // Data integrity check: ensure the AI actually provided the old stats to delete.
    if (!statChanges.statsToDelete || statChanges.statsToDelete.length === 0) {
        console.warn("Reconstruction AI did not return any stats to delete. Manually adding old stats to deletion list.");
        statChanges.statsToDelete = oldStatNames;
    }

    return statChanges as StatChanges;
}

export async function sanitizeGameState(
    gameState: GameState,
    geminiService: GoogleGenAI
): Promise<{
    playerStatChanges: StatChanges;
    npcUpdates: { id: string; statsChanges: StatChanges }[];
    sanitizedPlotChronicle: string;
}> {
    const dataToSanitize = {
        playerStats: gameState.playerStats,
        npcs: gameState.npcs.map(npc => ({
            id: npc.id,
            name: npc.name,
            stats: npc.stats || {}
        })),
        plotChronicle: gameState.plotChronicle
    };

    const prompt = prompts.GAME_STATE_SANITIZATION_PROMPT
        .replace('{GAME_DATA_JSON_PLACEHOLDER}', JSON.stringify(dataToSanitize, null, 2));

    const result = await client.callJsonAI(prompt, schemas.sanitizedGameStateSchema, geminiService, gameState.worldContext.isNsfw);
    const sanitizedData = client.parseAndValidateJsonResponse(result.text);

    return {
        playerStatChanges: sanitizedData.playerStatChanges,
        npcUpdates: sanitizedData.npcUpdates,
        sanitizedPlotChronicle: sanitizedData.sanitizedPlotChronicle
    };
}
