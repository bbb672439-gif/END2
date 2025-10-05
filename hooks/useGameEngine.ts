

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSettings } from './useSettings';
import { WorldCreationState, GameState, GameTurn, CharacterStats, NPC, NPCUpdate, CharacterStat, CharacterStatUpdate, Skill, LustModeFlavor, ApiKeySource, NpcMindset, Ability, DestinyCompassMode, StatChanges, AiSettings, NarrativePerspective, EntityTarget, StatScopes, StatType, StatTypeGroup, ChronicleEntry } from '../types';
import * as storytellerService from '../services/GeminiStorytellerService';
import * as GameSaveService from '../services/GameSaveService';

/**
 * Converts an array of stat updates from the AI into the CharacterStats object format used by the game state.
 * @param updates - The array of stat update objects from the AI.
 * @returns A CharacterStats object.
 */
function convertStatUpdatesArrayToObject(updates: CharacterStatUpdate[]): CharacterStats {
    const statsObject: CharacterStats = {};
    if (!updates || !Array.isArray(updates)) {
        return statsObject;
    }
    for (const update of updates) {
        // The 'name' property from the update becomes the key.
        const { name, ...restOfStat } = update;
        if (name) {
            statsObject[name] = restOfStat;
        }
    }
    return statsObject;
}


function applyNpcUpdates(currentNpcs: NPC[], updates: NPCUpdate[]): NPC[] {
    let newNpcList = [...currentNpcs];

    updates.forEach(update => {
        const index = newNpcList.findIndex(npc => npc.id === update.id);

        switch (update.action) {
            case 'CREATE':
                if (index === -1 && update.payload) {
                    const { statsChanges, ...otherPayload } = update.payload;
                    const statsObject = convertStatUpdatesArrayToObject(statsChanges?.statsToUpdate || []);
                    
                    const newNpc: NPC = {
                        id: update.id,
                        name: otherPayload.name || "Nhân vật không tên",
                        gender: otherPayload.gender || "Chưa rõ",
                        personality: otherPayload.personality || "Chưa rõ",
                        relationship: otherPayload.relationship || "Chưa rõ",
                        status: otherPayload.status || "Chưa có thông tin.",
                        lastInteractionSummary: otherPayload.lastInteractionSummary || "Chưa có tương tác.",
                        stats: Object.keys(statsObject).length > 0 ? statsObject : undefined,
                        isProtected: otherPayload.isProtected || false,
                        sortOrder: newNpcList.length,
                    };

                    newNpcList.push(newNpc);
                }
                break;
            case 'UPDATE':
                 if (index !== -1 && update.payload) {
                    const existingNpc = newNpcList[index];
                    const { statsChanges, ...otherPayload } = update.payload;

                    const newNpcStats = { ...(existingNpc.stats || {}) };

                    if (statsChanges) {
                        // Handle deletions
                        (statsChanges.statsToDelete || []).forEach(statName => {
                            delete newNpcStats[statName];
                        });
                        // Handle updates/additions
                        (statsChanges.statsToUpdate || []).forEach(statUpdate => {
                            const { name, ...restOfStat } = statUpdate;
                            if (name) {
                                newNpcStats[name] = restOfStat;
                            }
                        });
                    }

                    const updatedNpc: NPC = {
                        ...existingNpc,
                        ...otherPayload,
                        stats: Object.keys(newNpcStats).length > 0 ? newNpcStats : undefined
                    };

                    // Data Integrity Check
                    if (!updatedNpc.personality) updatedNpc.personality = "Chưa rõ";
                    if (!updatedNpc.relationship) updatedNpc.relationship = "Chưa rõ";
                    if (!updatedNpc.status) updatedNpc.status = "Chưa có thông tin.";
                    if (!updatedNpc.lastInteractionSummary) updatedNpc.lastInteractionSummary = "Chưa có tương tác.";

                    newNpcList[index] = updatedNpc;
                }
                break;
            case 'DELETE':
                if (index !== -1) {
                    const npcToDelete = newNpcList[index];
                    if (npcToDelete.isProtected) {
                        break;
                    }
                    newNpcList.splice(index, 1);
                }
                break;
        }
    });

    return newNpcList;
}

const defaultAiSettings: AiSettings = {
    isLogicModeOn: true,
    lustModeFlavor: null,
    npcMindset: 'DEFAULT',
    isConscienceModeOn: false,
    isStrictInterpretationOn: false,
    destinyCompassMode: 'NORMAL',
    flowOfDestinyInterval: 3,
};

type ActionContext = {
    type: 'initializeGame' | 'handlePlayerChoice' | 'manuallyAcquireSkill' | 'createPowerFromDescription' | 'refineStats' | 'rewriteTurn' | 'reconstructEntity' | 'correctTurn' | 'sanitizeGameState';
    payload: any;
};

export function useGameEngine(
    initialData: WorldCreationState | GameState | null,
    settingsHook: ReturnType<typeof useSettings>
) {
    const [gameState, setGameState] = useState<GameState | null>(null);
    const [previousGameState, setPreviousGameState] = useState<GameState | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastTurnTokenCount, setLastTurnTokenCount] = useState(0);
    const [totalTokenCount, setTotalTokenCount] = useState(0);
    const [skillToLearn, setSkillToLearn] = useState<Skill | null>(null);
    const [npcToDelete, setNpcToDelete] = useState<NPC | null>(null);
    const [presentNpcIds, setPresentNpcIds] = useState<string[] | null>(null);
    const [recentlyUpdatedPlayerStats, setRecentlyUpdatedPlayerStats] = useState<Set<string>>(new Set());
    const [recentlyUpdatedNpcStats, setRecentlyUpdatedNpcStats] = useState<Map<string, Set<string>>>(new Map());
    
    const [skillToDelete, setSkillToDelete] = useState<Skill | null>(null);
    const [editingAbility, setEditingAbility] = useState<{ skillName: string; ability: Ability } | null>(null);
    const [lastFailedAction, setLastFailedAction] = useState<ActionContext | null>(null);

    const { settings, rotateApiKey } = settingsHook;
    
    const retryAttemptRef = useRef(0);
    const prevApiKeyIndexRef = useRef(settings.currentApiKeyIndex);

    const canRetry = !!lastFailedAction;
    const canRewrite = !!previousGameState && !isLoading;
    const canCorrect = canRewrite;


    const handleApiError = (e: any, context: ActionContext) => {
        console.error(`API Error during ${context.type}:`, e);

        // Capture the index of the key that just failed, BEFORE any rotation happens.
        const failedKeyIndex = settings.currentApiKeyIndex;

        const errorMessage = e.message || "Lỗi không xác định";
        const canRotate = settings.apiKeySource === ApiKeySource.CUSTOM;
        const validKeys = canRotate ? settings.customApiKeys.filter(k => k.trim() !== '') : [];
        const maxAttempts = canRotate && validKeys.length > 0 ? validKeys.length : 1;

        // 1. Classify the error type based on its message content.
        const isKeyError = /API key not valid|permission denied|quota|API_KEY/i.test(errorMessage);
        const isSafetyError = /\[safety\]|blocked|stop|PROHIBITED_CONTENT/i.test(errorMessage);

        // 2. Handle the error based on its classification.
        if (isSafetyError) {
             const finalErrorMessage = `Hành động của bạn đã bị chặn bởi bộ lọc an toàn của AI. Điều này thường xảy ra với nội dung quá nhạy cảm.\n\n**Gợi ý:**\n1. Nhấn **"Thử lại"** (đôi khi có thể thành công).\n2. Sử dụng chức năng **"Làm Sạch Dữ Liệu"** trong Bảng Điều Khiển Thực Thể để giảm độ nhạy cảm của dữ liệu game.\n3. Chỉnh sửa hành động của bạn theo hướng trung tính hơn.\n\nChi tiết lỗi: ${errorMessage}`;
            setError(finalErrorMessage);
            setIsLoading(false);
            setLastFailedAction(context); // Allow retry for safety errors
            retryAttemptRef.current = 0;
            return;
        }

        if (isKeyError) {
            // --- This is a KEY error, so we attempt to rotate to the next key. ---
            if (retryAttemptRef.current < maxAttempts - 1) {
                // There are more keys to try.
                retryAttemptRef.current += 1;
                setLastFailedAction(context);
                
                // Provide intermediate feedback to the user while trying the next key.
                setError(`Khóa API ở vị trí ${failedKeyIndex + 1} đã gặp lỗi. Đang thử khóa tiếp theo...`);
                
                // Rotate the key. The useEffect will then trigger the retry.
                rotateApiKey();
            } else {
                // All available keys have been tried and failed.
                let finalErrorMessage = `Khóa API (vị trí ${failedKeyIndex + 1}) đã gặp lỗi hoặc hết hạn mức.\n\nChi tiết: ${errorMessage}`;
                if (canRotate && maxAttempts > 1) {
                    finalErrorMessage = `Tất cả ${maxAttempts} khóa API cung cấp đều đã gặp lỗi. Lỗi cuối cùng tại vị trí ${failedKeyIndex + 1}.\n\nVui lòng kiểm tra lại danh sách khóa.\n\nChi tiết: ${errorMessage}`;
                }
                
                setError(finalErrorMessage);
                setIsLoading(false);
                setLastFailedAction(context); // Keep it so user can manually retry if they fix the key
            }
        } else {
            // --- This is a GENERAL/OTHER error. Do NOT rotate the key. Inform the user. ---
            const finalErrorMessage = `Đã xảy ra lỗi không mong muốn từ phía API.\n\nChi tiết: ${errorMessage}`;
            setError(finalErrorMessage);
            setIsLoading(false);
            setLastFailedAction(context); // Allow manual retry for general errors
        }
    };

    const triggerRetry = useCallback(() => {
        if (!lastFailedAction) return;

        setError(null);
        setIsLoading(true);

        const { type, payload } = lastFailedAction;
        
        console.log(`Retrying action: ${type} (Attempt ${retryAttemptRef.current + 1})`);

        switch (type) {
            case 'initializeGame':
                initializeGame({ isRetry: true });
                break;
            case 'handlePlayerChoice':
                handlePlayerChoice(payload.choice, { isRetry: true, isRewrite: payload.isRewrite, isCorrection: payload.isCorrection });
                break;
            case 'createPowerFromDescription':
                createPowerFromDescription(payload.name, payload.description, { isRetry: true });
                break;
            case 'manuallyAcquireSkill':
                manuallyAcquireSkill(payload.statName, { isRetry: true });
                break;
            case 'refineStats':
                handleRefineStats(payload.target, payload.scopes, { isRetry: true });
                break;
            case 'rewriteTurn':
                 handleRewriteTurn({ isRetry: true });
                break;
            case 'correctTurn':
                 handleCorrectTurn({ isRetry: true });
                break;
            case 'reconstructEntity':
                handleReconstructEntity(payload.target, payload.directive, payload.newPersonality, { isRetry: true });
                break;
            case 'sanitizeGameState':
                handleSanitizeGameState({ isRetry: true });
                break;
        }
    }, [lastFailedAction, settingsHook.geminiService]);

    // Auto-retry when the key index changes due to rotation.
    useEffect(() => {
        if (settings.currentApiKeyIndex !== prevApiKeyIndexRef.current && lastFailedAction) {
            console.log("API key rotated, attempting auto-retry...");
            triggerRetry();
        }
        prevApiKeyIndexRef.current = settings.currentApiKeyIndex;
    }, [settings.currentApiKeyIndex, lastFailedAction, triggerRetry]);


    const initializeGame = useCallback(async (options = { isRetry: false }) => {
        if (!options.isRetry) {
            setLastFailedAction(null);
            retryAttemptRef.current = 0;
        }
        if (gameState && 'history' in gameState) return;
        if (!initialData) {
            setError("Không có dữ liệu để bắt đầu game.");
            setIsLoading(false);
            return;
        }
        setIsLoading(true);
        setError(null);
        setPresentNpcIds(null); 
        setRecentlyUpdatedPlayerStats(new Set());
        setRecentlyUpdatedNpcStats(new Map());
        setPreviousGameState(null);
        
        if ('history' in initialData) {
            // Hydrate for backward compatibility
            if (!initialData.aiSettings) {
                initialData.aiSettings = { ...defaultAiSettings };
            }
             if (initialData.aiSettings.flowOfDestinyInterval === undefined) {
                initialData.aiSettings.flowOfDestinyInterval = 3;
            }
             if (initialData.turnSinceLastWorldTurn === undefined) {
                initialData.turnSinceLastWorldTurn = 0;
            }
             if (initialData.playerStats && Object.values(initialData.playerStats).some(s => s && typeof (s as any).value !== 'undefined')) {
                console.warn("Loading an old save format. Display might be incorrect.");
            }
            if (!initialData.plotChronicle) initialData.plotChronicle = '';
            if (!Array.isArray(initialData.playerSkills)) initialData.playerSkills = [];
            if (!Array.isArray(initialData.chronicleHistory)) initialData.chronicleHistory = [];
            
            const isOldSave = initialData.npcs.some(npc => npc.sortOrder === undefined);
            if (isOldSave) {
                initialData.npcs.sort((a, b) => a.name.localeCompare(b.name));
                initialData.npcs = initialData.npcs.map((npc, index) => ({
                     ...npc,
                     isProtected: !!npc.isProtected,
                     sortOrder: index,
                }));
            } else {
                initialData.npcs = initialData.npcs.map(npc => ({ ...npc, isProtected: !!npc.isProtected }))
                                                  .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
            }
            if (!initialData.playerStatOrder || !Array.isArray(initialData.playerStatOrder)) {
                initialData.playerStatOrder = Object.keys(initialData.playerStats).sort((a, b) => a.localeCompare(b));
            }

            setGameState(initialData);
            const totalTokens = initialData.history.reduce((sum, turn) => sum + (turn.tokenCount || 0), 0);
            setTotalTokenCount(totalTokens);
            setLastTurnTokenCount(initialData.history[initialData.history.length - 1]?.tokenCount || 0);
            setIsLoading(false);
            return;
        }

        const worldState = initialData;
        const geminiService = settingsHook.geminiService;
        if (!geminiService) {
            setError("Dịch vụ Gemini chưa được khởi tạo. Vui lòng kiểm tra lại thiết lập.");
            setIsLoading(false);
            return;
        }
        try {
            const { initialTurn, initialPlayerStatChanges, initialNpcUpdates, initialPlayerSkills, plotChronicle, presentNpcIds: initialPresentNpcs, summaryText } = await storytellerService.initializeStory(worldState, geminiService);
            const initialPlayerStats = convertStatUpdatesArrayToObject(initialPlayerStatChanges.statsToUpdate || []);
            const initialNpcs = applyNpcUpdates([], initialNpcUpdates);
            const initialPlayerStatOrder = Object.keys(initialPlayerStats).sort((a, b) => a.localeCompare(b));
            
            const now = new Date();
            const firstChronicleEntry: ChronicleEntry = {
                turnNumber: 1,
                timestamp: now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                isoTimestamp: now.toISOString(),
                summary: summaryText,
            };

            const newState: GameState = {
                history: [initialTurn],
                playerStats: initialPlayerStats,
                playerStatOrder: initialPlayerStatOrder,
                worldContext: worldState,
                npcs: initialNpcs,
                playerSkills: initialPlayerSkills,
                plotChronicle: plotChronicle,
                aiSettings: { ...defaultAiSettings },
                chronicleHistory: [firstChronicleEntry],
                turnSinceLastWorldTurn: 0,
            };
            setGameState(newState);
            GameSaveService.saveAutoSave(newState);
            setPresentNpcIds(initialPresentNpcs);
            const tokenCount = initialTurn.tokenCount || 0;
            setLastTurnTokenCount(tokenCount);
            setTotalTokenCount(tokenCount);
            setLastFailedAction(null);
            setIsLoading(false);
        } catch (e: any) {
            handleApiError(e, { type: 'initializeGame', payload: {} });
        }
    }, [initialData, settingsHook.geminiService, gameState]);

    useEffect(() => {
        // This effect will only run once when the component mounts with initialData.
        if (initialData) {
            // We use a flag to prevent re-initialization if the component re-renders.
            if (!gameState) {
                 initializeGame();
            }
        } else {
            setIsLoading(false);
        }
    }, [initialData, gameState, initializeGame]);


    const handlePlayerChoice = useCallback(async (choice: string, options = { isRetry: false, isRewrite: false, isCorrection: false }) => {
        if (!options.isRetry && !options.isRewrite && !options.isCorrection) {
            setLastFailedAction(null);
            retryAttemptRef.current = 0;
        }
        
        const geminiService = settingsHook.geminiService;
        if (!gameState || !geminiService) return;
        
        if (!options.isRewrite && !options.isCorrection && !options.isRetry) {
             setPreviousGameState(gameState);
        }
        
        setIsLoading(true);
        setError(null);

        const currentOrder = gameState.playerStatOrder || [];
        const { isLogicModeOn, lustModeFlavor, npcMindset, isConscienceModeOn, isStrictInterpretationOn, destinyCompassMode, flowOfDestinyInterval } = gameState.aiSettings;
        const shouldTriggerWorldTurn = flowOfDestinyInterval !== null && gameState.turnSinceLastWorldTurn >= flowOfDestinyInterval;

        // --- Expired Status Sync Logic ---
        const expiredPlayerStatNames: string[] = [];
        if (gameState.playerStats) {
            for (const statName in gameState.playerStats) {
                const stat = gameState.playerStats[statName];
                if (stat?.duration === 1) { 
                    expiredPlayerStatNames.push(statName);
                }
            }
        }

        const expiredNpcStatNames = new Map<string, string[]>();
        if (gameState.npcs) {
            gameState.npcs.forEach(npc => {
                if (npc.stats) {
                    const expiredList: string[] = [];
                    for (const statName in npc.stats) {
                        const stat = npc.stats[statName];
                        if (stat?.duration === 1) {
                            expiredList.push(statName);
                        }
                    }
                    if (expiredList.length > 0) {
                        expiredNpcStatNames.set(npc.id, expiredList);
                    }
                }
            });
        }
        // --- End of Expired Status Sync Logic ---
        
        // --- START OF TURN: Apply duration countdown to EXISTING stats from the previous turn. ---
        const playerStatsAfterTick = { ...gameState.playerStats };
        for (const statName in playerStatsAfterTick) {
            const stat = playerStatsAfterTick[statName];
            if (stat?.duration !== undefined && typeof stat.duration === 'number') {
                const updatedStat = { ...stat, duration: stat.duration - 1 };
                if (updatedStat.duration <= 0) {
                    delete playerStatsAfterTick[statName];
                } else {
                    playerStatsAfterTick[statName] = updatedStat;
                }
            }
        }

        const npcsAfterTick = gameState.npcs.map(npc => {
            if (!npc.stats) return npc;
            const statsAfterTick = { ...npc.stats };
            let statsChanged = false;
            for (const statName in statsAfterTick) {
                const stat = statsAfterTick[statName];
                if (stat && typeof stat.duration === 'number') {
                    const updatedStat = { ...stat, duration: stat.duration - 1 };
                    statsChanged = true;
                    if (updatedStat.duration <= 0) {
                        delete statsAfterTick[statName];
                    } else {
                        statsAfterTick[statName] = updatedStat;
                    }
                }
            }
            return statsChanged ? { ...npc, stats: statsAfterTick } : npc;
        });

        const stateBeforeAICall = {
            ...gameState,
            playerStats: playerStatsAfterTick,
            npcs: npcsAfterTick,
        };


        try {
            const { newTurn, playerStatChanges, npcUpdates, newlyAcquiredSkill, newPlotChronicle, presentNpcIds: newPresentNpcIds, summaryText } = await storytellerService.continueStory(
                stateBeforeAICall, choice, geminiService, isLogicModeOn, lustModeFlavor, npcMindset, 
                isConscienceModeOn, isStrictInterpretationOn, destinyCompassMode,
                expiredPlayerStatNames, expiredNpcStatNames, options.isRewrite, shouldTriggerWorldTurn,
                options.isCorrection
            );
            
            setLastFailedAction(null);

            // --- APPLY AI CHANGES for the CURRENT turn ---
            const { statsToUpdate = [], statsToDelete = [] } = playerStatChanges || {};
            const newPlayerStats = { ...stateBeforeAICall.playerStats };

            statsToDelete.forEach(statName => {
                delete newPlayerStats[statName];
            });

            statsToUpdate.forEach(update => {
                const { name, ...rest } = update;
                if (name) newPlayerStats[name] = rest;
            });
            
            // --- HIGHLIGHTS from player turn ---
            const playerChangesToHighlight = new Set([...statsToUpdate.map(u => u.name), ...statsToDelete]);
            const npcChangesToHighlight = new Map<string, Set<string>>();
            npcUpdates.forEach(update => {
                if ((update.action === 'CREATE' || update.action === 'UPDATE') && update.payload?.statsChanges) {
                    const updatedKeys = (update.payload.statsChanges.statsToUpdate || []).map(s => s.name);
                    const deletedKeys = update.payload.statsChanges.statsToDelete || [];
                    const allChangedKeys = new Set([...updatedKeys, ...deletedKeys]);
                    if (allChangedKeys.size > 0) {
                        npcChangesToHighlight.set(update.id, allChangedKeys);
                    }
                }
            });
            // --- END HIGHLIGHTS from player turn ---

            const updatedNpcs = applyNpcUpdates(stateBeforeAICall.npcs, npcUpdates);

            // --- Update Player Stat Order ---
            const statsToKeepInOrder = new Set(Object.keys(newPlayerStats));
            const filteredOrder = currentOrder.filter(key => statsToKeepInOrder.has(key));
            const newlyAddedKeys = Object.keys(newPlayerStats).filter(key => !filteredOrder.includes(key));
            const newPlayerStatOrder = [...filteredOrder, ...newlyAddedKeys];
            
            // --- Create new Chronicle Entry ---
            const now = new Date();
            const newChronicleEntry: ChronicleEntry = {
                turnNumber: gameState.history.length + 1,
                timestamp: now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                isoTimestamp: now.toISOString(),
                summary: summaryText,
            };

            // --- Finalize New State AFTER PLAYER TURN ---
            const finalState: GameState = {
                ...gameState,
                history: [...gameState.history, newTurn],
                playerStats: newPlayerStats,
                playerStatOrder: newPlayerStatOrder,
                npcs: updatedNpcs,
                plotChronicle: newPlotChronicle,
                chronicleHistory: [...gameState.chronicleHistory, newChronicleEntry],
                turnSinceLastWorldTurn: shouldTriggerWorldTurn ? 0 : gameState.turnSinceLastWorldTurn + 1,
            };

            // --- SET HIGHLIGHTS and other states at the end ---
            setRecentlyUpdatedPlayerStats(playerChangesToHighlight);
            setRecentlyUpdatedNpcStats(npcChangesToHighlight);

            setGameState(finalState);
            GameSaveService.saveAutoSave(finalState);
            setPresentNpcIds(newPresentNpcIds);
            
            const tokenCount = newTurn.tokenCount || 0;
            setLastTurnTokenCount(tokenCount);
            setTotalTokenCount(prev => prev + tokenCount);
            if (newlyAcquiredSkill) setSkillToLearn(newlyAcquiredSkill);
            setIsLoading(false);

        } catch (e: any) {
            handleApiError(e, { type: 'handlePlayerChoice', payload: { choice, isRewrite: options.isRewrite, isCorrection: options.isCorrection } });
        }
    }, [gameState, settingsHook.geminiService, presentNpcIds]);

    const handleRewriteTurn = useCallback(async (options = { isRetry: false }) => {
         if (!options.isRetry) {
            setLastFailedAction(null);
            retryAttemptRef.current = 0;
        }

        if (!previousGameState || !gameState) {
            console.error("Rewrite called without a previous state to revert to.");
            setError("Không thể viết lại, không tìm thấy trạng thái lượt trước.");
            setIsLoading(false);
            return;
        }
        const lastAction = gameState.history[gameState.history.length - 1]?.playerAction;
        if (!lastAction) {
            console.error("Cannot rewrite a turn with no player action.");
            setError("Không thể viết lại lượt truyện mở đầu.");
            setIsLoading(false);
            return;
        }
        
        // Immediately revert state for UI
        setGameState(previousGameState);
        // Clear flashing highlights from the previous turn's results
        setRecentlyUpdatedPlayerStats(new Set());
        setRecentlyUpdatedNpcStats(new Map());
        // Restore total token count from before the turn
        setTotalTokenCount(prev => prev - (gameState.history[gameState.history.length - 1]?.tokenCount || 0));

        // Call handlePlayerChoice with the rewrite flag
        // It will append the new turn to the history of the previousGameState
        await handlePlayerChoice(lastAction, { isRetry: false, isRewrite: true, isCorrection: false });

    }, [gameState, previousGameState, handlePlayerChoice]);
    
    const handleCorrectTurn = useCallback(async (options = { isRetry: false }) => {
         if (!options.isRetry) {
            setLastFailedAction(null);
            retryAttemptRef.current = 0;
        }

        if (!previousGameState || !gameState) {
            console.error("Correction called without a previous state to revert to.");
            setError("Không thể chỉnh lối, không tìm thấy trạng thái lượt trước.");
            setIsLoading(false);
            return;
        }
        const lastAction = gameState.history[gameState.history.length - 1]?.playerAction;
        if (!lastAction) {
            console.error("Cannot correct a turn with no player action.");
            setError("Không thể chỉnh lối lượt truyện mở đầu.");
            setIsLoading(false);
            return;
        }
        
        // Immediately revert state for UI
        setGameState(previousGameState);
        // Clear flashing highlights from the previous turn's results
        setRecentlyUpdatedPlayerStats(new Set());
        setRecentlyUpdatedNpcStats(new Map());
        // Restore total token count from before the turn
        setTotalTokenCount(prev => prev - (gameState.history[gameState.history.length - 1]?.tokenCount || 0));

        await handlePlayerChoice(lastAction, { isRetry: false, isRewrite: false, isCorrection: true });

    }, [gameState, previousGameState, handlePlayerChoice]);
    
    const confirmLearnSkill = (skill: Skill) => {
        if (!gameState) return;
        setGameState(prevState => {
            if (!prevState) return null;
            
            // Auto-save the new skill state
            const newState = {
                ...prevState,
                playerSkills: prevState.playerSkills.some(s => s.name === skill.name) 
                    ? prevState.playerSkills 
                    : [...prevState.playerSkills, skill],
            };
            GameSaveService.saveAutoSave(newState);
            return newState;
        });
        setSkillToLearn(null);
    };
    
    const declineLearnSkill = (skill: Skill) => {
        setSkillToLearn(null);
    };

    const manuallyAcquireSkill = useCallback(async (statName: string, options = { isRetry: false }) => {
        if (!options.isRetry) {
            setLastFailedAction(null);
            retryAttemptRef.current = 0;
        }
        
        const geminiService = settingsHook.geminiService;
        if (!gameState || !geminiService) return;

        setIsLoading(true);
        setError(null);
        
        try {
            const generatedSkill = await storytellerService.generateSkillFromStat(
                statName,
                gameState.worldContext,
                geminiService
            );
            
            setSkillToLearn(generatedSkill);
            setLastFailedAction(null);
            setIsLoading(false);

        } catch (e: any) {
            handleApiError(e, { type: 'manuallyAcquireSkill', payload: { statName } });
        }
    }, [gameState, settingsHook.geminiService]);
    
    const createPowerFromDescription = useCallback(async (name: string, description: string, options = { isRetry: false }) => {
        if (!options.isRetry) {
            setLastFailedAction(null);
            retryAttemptRef.current = 0;
        }
        
        const geminiService = settingsHook.geminiService;
        if (!gameState || !geminiService) return;

        setIsLoading(true);
        setError(null);
        
        try {
            const generatedSkill = await storytellerService.generateSkillFromUserInput(
                name,
                description,
                gameState.worldContext,
                geminiService
            );
            
            setSkillToLearn(generatedSkill);
            setLastFailedAction(null);
            setIsLoading(false);
        } catch (e: any) {
            handleApiError(e, { type: 'createPowerFromDescription', payload: { name, description } });
        }
    }, [gameState, settingsHook.geminiService]);

    const triggerSaveToFile = () => {
        if (gameState) {
            GameSaveService.saveToFile(gameState);
        }
    };

    const toggleNpcProtection = (npcId: string) => {
        setGameState(prevState => {
            if (!prevState) return null;

            const newNpcs = prevState.npcs.map(npc => {
                if (npc.id === npcId) {
                    return { ...npc, isProtected: !npc.isProtected };
                }
                return npc;
            });

            return { ...prevState, npcs: newNpcs };
        });
    };

    const reorderNpc = useCallback((npcId: string, direction: 'up' | 'down') => {
        setGameState(prevState => {
            if (!prevState) return null;

            const npcs = [...prevState.npcs];
            const index = npcs.findIndex(n => n.id === npcId);

            if (index === -1) return prevState;

            if (direction === 'up' && index > 0) {
                [npcs[index], npcs[index - 1]] = [npcs[index - 1], npcs[index]];
            } else if (direction === 'down' && index < npcs.length - 1) {
                [npcs[index], npcs[index + 1]] = [npcs[index + 1], npcs[index]];
            } else {
                return prevState;
            }

            const updatedNpcsWithSortOrder = npcs.map((npc, i) => ({
                ...npc,
                sortOrder: i
            }));
            
            return { ...prevState, npcs: updatedNpcsWithSortOrder };
        });
    }, []);
    
    const requestNpcDeletion = (npcId: string) => {
        const npc = gameState?.npcs.find(n => n.id === npcId);
        if (npc) {
            setNpcToDelete(npc);
        }
    };

    const cancelNpcDeletion = () => {
        setNpcToDelete(null);
    };

    const confirmNpcDeletion = () => {
        if (!gameState || !npcToDelete) return;
        
        setGameState(prevState => {
            if (!prevState) return null;
            const newNpcs = prevState.npcs.filter(npc => npc.id !== npcToDelete.id);
            return { ...prevState, npcs: newNpcs };
        });

        setNpcToDelete(null);
    };
    
    const requestSkillDeletion = (skill: Skill) => {
        setSkillToDelete(skill);
    };

    const cancelSkillDeletion = () => {
        setSkillToDelete(null);
    };

    const confirmSkillDeletion = () => {
        if (!gameState || !skillToDelete) return;

        setGameState(prevState => {
            if (!prevState) return null;
            const newSkills = prevState.playerSkills.filter(skill => skill.name !== skillToDelete.name);
            return { ...prevState, playerSkills: newSkills };
        });

        setSkillToDelete(null);
    };
    
    const requestAbilityEdit = (skillName: string, ability: Ability) => {
        setEditingAbility({ skillName, ability });
    };

    const cancelAbilityEdit = () => {
        setEditingAbility(null);
    };

    const confirmAbilityEdit = (originalAbilityName: string, updatedData: { name: string, description: string }) => {
        if (!gameState || !editingAbility) return;

        setGameState(prevState => {
            if (!prevState) return null;

            const newSkills = prevState.playerSkills.map(skill => {
                if (skill.name === editingAbility.skillName) {
                    const newAbilities = skill.abilities.map(ability => {
                        if (ability.name === originalAbilityName) {
                            return { ...ability, name: updatedData.name, description: updatedData.description };
                        }
                        return ability;
                    });
                    return { ...skill, abilities: newAbilities };
                }
                return skill;
            });

            return { ...prevState, playerSkills: newSkills };
        });
        setEditingAbility(null);
    };

    const handleUpdateStat = useCallback((
        ownerType: 'player' | 'npc',
        ownerId: string | undefined,
        oldStatName: string,
        newStatData: CharacterStat & { name: string }
    ) => {
        setGameState(prevState => {
            if (!prevState) return null;
            let newState = { ...prevState };

            if (ownerType === 'player') {
                const newPlayerStats = { ...newState.playerStats };
                
                if (oldStatName !== newStatData.name) {
                    delete newPlayerStats[oldStatName];
                }
                const { name, ...rest } = newStatData;
                newPlayerStats[name] = rest;
                
                const newOrder = [...(newState.playerStatOrder || [])];
                const oldIndex = newOrder.indexOf(oldStatName);
                if (oldIndex !== -1) {
                    newOrder.splice(oldIndex, 1, newStatData.name);
                } else {
                    newOrder.push(newStatData.name);
                }

                newState = { ...newState, playerStats: newPlayerStats, playerStatOrder: newOrder };

            } else if (ownerType === 'npc' && ownerId) {
                const newNpcs = newState.npcs.map(npc => {
                    if (npc.id === ownerId) {
                        const newNpcStats = { ...(npc.stats || {}) };
                        if (oldStatName !== newStatData.name) {
                            delete newNpcStats[oldStatName];
                        }
                        const { name, ...rest } = newStatData;
                        newNpcStats[name] = rest;
                        return { ...npc, stats: newNpcStats };
                    }
                    return npc;
                });
                newState = { ...newState, npcs: newNpcs };
            }
            
            return newState;
        });
    }, []);

    const handleDeleteStat = useCallback((
        ownerType: 'player' | 'npc',
        ownerId: string | undefined,
        statName: string
    ) => {
        setGameState(prevState => {
            if (!prevState) return null;
            let newState = { ...prevState };

            if (ownerType === 'player') {
                const newPlayerStats = { ...newState.playerStats };
                delete newPlayerStats[statName];

                const newOrder = (newState.playerStatOrder || []).filter(name => name !== statName);
                newState = { ...newState, playerStats: newPlayerStats, playerStatOrder: newOrder };

            } else if (ownerType === 'npc' && ownerId) {
                const newNpcs = newState.npcs.map(npc => {
                    if (npc.id === ownerId) {
                        if (!npc.stats) return npc;
                        const newNpcStats = { ...npc.stats };
                        delete newNpcStats[statName];
                        return { ...npc, stats: newNpcStats };
                    }
                    return npc;
                });
                newState = { ...newState, npcs: newNpcs };
            }

            return newState;
        });
    }, []);

    const handleCreateStat = useCallback((newStatData: CharacterStat & { name: string }) => {
        setGameState(prevState => {
            if (!prevState) return null;

            const { name, ...rest } = newStatData;

            const newPlayerStats = {
                ...prevState.playerStats,
                [name]: rest,
            };

            const newPlayerStatOrder = [...(prevState.playerStatOrder || []), name];

            return {
                ...prevState,
                playerStats: newPlayerStats,
                playerStatOrder: newPlayerStatOrder,
            };
        });
    }, []);

    const updateAiSettings = useCallback((newSettings: Partial<AiSettings>) => {
        setGameState(prevState => {
            if (!prevState) return null;
            
            const updatedSettings = {
                ...prevState.aiSettings,
                ...newSettings,
            };

            // Logic dependency: If Lust Mode is turned on, Strict Interpretation must be turned off.
            if (newSettings.lustModeFlavor !== undefined && newSettings.lustModeFlavor !== null) {
                updatedSettings.isStrictInterpretationOn = false;
            }
            
            return {
                ...prevState,
                aiSettings: updatedSettings,
            };
        });
    }, []);

    const updateNarrativePerspective = useCallback((newPerspective: NarrativePerspective) => {
        setGameState(prevState => {
            if (!prevState) return null;
            return {
                ...prevState,
                worldContext: {
                    ...prevState.worldContext,
                    narrativePerspective: newPerspective,
                },
            };
        });
    }, []);

    // --- Entity Control Panel Logic ---
    const getStatTypesForScope = (scopes: StatScopes): StatType[] => {
        const selectedTypes: StatType[] = [];
        if (scopes.REGULAR) {
            selectedTypes.push(StatType.GOOD, StatType.BAD, StatType.INJURY, StatType.NEUTRAL, StatType.NSFW);
        }
        if (scopes.SPECIAL) {
            selectedTypes.push(StatType.SPECIAL);
        }
        if (scopes.KNOWLEDGE) {
            selectedTypes.push(StatType.KNOWLEDGE);
        }
        return selectedTypes;
    };

    const handleMassDeleteStats = useCallback((target: EntityTarget, scopes: StatScopes) => {
        setGameState(prevState => {
            if (!prevState) return null;

            const typesToDelete = new Set(getStatTypesForScope(scopes));
            if (typesToDelete.size === 0) return prevState;
            
            let newPlayerStats = { ...prevState.playerStats };
            let newNpcs = [...prevState.npcs];

            // Target Player
            if (target === 'PLAYER' || target === 'PLAYER_AND_ALL_NPCS') {
                const filteredPlayerStats: CharacterStats = {};
                for (const key in newPlayerStats) {
                    if (!typesToDelete.has(newPlayerStats[key].type)) {
                        filteredPlayerStats[key] = newPlayerStats[key];
                    }
                }
                newPlayerStats = filteredPlayerStats;
            }

            // Target NPCs
            const isTargetingAllNpcs = target === 'ALL_NPCS' || target === 'PLAYER_AND_ALL_NPCS';
            newNpcs = newNpcs.map(npc => {
                const isSpecificTargetNpc = !isTargetingAllNpcs && target === npc.id;
                if ((isTargetingAllNpcs || isSpecificTargetNpc) && npc.stats) {
                    const filteredNpcStats: CharacterStats = {};
                    for (const key in npc.stats) {
                        if (!typesToDelete.has(npc.stats[key].type)) {
                            filteredNpcStats[key] = npc.stats[key];
                        }
                    }
                    return { ...npc, stats: Object.keys(filteredNpcStats).length > 0 ? filteredNpcStats : undefined };
                }
                return npc;
            });

            const newPlayerStatOrder = prevState.playerStatOrder?.filter(key => key in newPlayerStats);

            return { ...prevState, playerStats: newPlayerStats, playerStatOrder: newPlayerStatOrder, npcs: newNpcs };
        });
    }, []);
    
    const handleRefineStats = useCallback(async (target: EntityTarget, scopes: StatScopes, options = { isRetry: false }) => {
        if (!options.isRetry) {
            setLastFailedAction(null);
            retryAttemptRef.current = 0;
        }

        const geminiService = settingsHook.geminiService;
        if (!gameState || !geminiService) return;

        const typesToRefine = new Set(getStatTypesForScope(scopes));
        if (typesToRefine.size === 0) return;
        
        setIsLoading(true);
        setError(null);
        // Clear highlights at the start of the action
        setRecentlyUpdatedPlayerStats(new Set());
        setRecentlyUpdatedNpcStats(new Map());

        try {
            const refinePromises: Promise<void>[] = [];
            const targetsToProcess: { type: 'player' | 'npc'; id?: string }[] = [];
            
            const isSpecificNpc = target !== 'PLAYER' && target !== 'ALL_NPCS' && target !== 'PLAYER_AND_ALL_NPCS';

            if (target === 'PLAYER' || target === 'PLAYER_AND_ALL_NPCS') {
                targetsToProcess.push({ type: 'player' });
            }

            if (target === 'ALL_NPCS' || target === 'PLAYER_AND_ALL_NPCS') {
                gameState.npcs.forEach(npc => targetsToProcess.push({ type: 'npc', id: npc.id }));
            } else if (isSpecificNpc) {
                 if (gameState.npcs.some(npc => npc.id === target)) {
                    targetsToProcess.push({ type: 'npc', id: target });
                }
            }
            
            for (const t of targetsToProcess) {
                const promise = (async () => {
                    let statsToRefine: CharacterStats = {};
                    if (t.type === 'player') {
                        statsToRefine = gameState.playerStats;
                    } else if (t.id) {
                        statsToRefine = gameState.npcs.find(n => n.id === t.id)?.stats || {};
                    }
                    
                    const filteredStats: CharacterStats = {};
                    Object.entries(statsToRefine).forEach(([key, stat]) => {
                        if (typesToRefine.has(stat.type)) {
                            filteredStats[key] = stat;
                        }
                    });

                    if (Object.keys(filteredStats).length > 0) {
                        const changes: StatChanges = await storytellerService.refineEntityStats(filteredStats, gameState.worldContext, geminiService);
                        // FIX: Defensively ensure API response for stats are arrays to prevent iterator errors on malformed data.
                        const statsToUpdate: CharacterStatUpdate[] = Array.isArray(changes.statsToUpdate) ? changes.statsToUpdate : [];
                        const statsToDelete: string[] = Array.isArray(changes.statsToDelete) ? changes.statsToDelete : [];
                        
                        // Collect changes for highlighting
                        const allChangedKeys = new Set([
                            ...statsToUpdate.map(s => s.name),
                            ...statsToDelete,
                        ]);

                        if (allChangedKeys.size > 0) {
                            if (t.type === 'player') {
                                setRecentlyUpdatedPlayerStats(prev => new Set([...prev, ...allChangedKeys]));
                            } else if (t.id) {
                                setRecentlyUpdatedNpcStats(prev => {
                                    const newMap = new Map(prev);
                                    const existingSet = newMap.get(t.id!) || new Set<string>();
                                    const updatedSet = new Set([...existingSet, ...allChangedKeys]);
                                    newMap.set(t.id!, updatedSet);
                                    return newMap;
                                });
                            }
                        }
                        
                        setGameState(prevState => {
                            if (!prevState) return null;
                            
                            let newState = { ...prevState };
                            if (t.type === 'player') {
                                let newPlayerStats = { ...newState.playerStats };
                                statsToDelete.forEach(key => delete newPlayerStats[key]);
                                statsToUpdate.forEach(s => { newPlayerStats[s.name] = { description: s.description, effect: s.effect, source: s.source, cure: s.cure, type: s.type, duration: s.duration }; });
                                newState.playerStats = newPlayerStats;
                                
                                let newOrder = newState.playerStatOrder?.filter(key => key in newPlayerStats) || [];
                                statsToUpdate.forEach(s => { if (!newOrder.includes(s.name)) newOrder.push(s.name) });
                                newState.playerStatOrder = newOrder;

                            } else if (t.id) {
                                newState.npcs = newState.npcs.map(npc => {
                                    if (npc.id === t.id) {
                                        let newNpcStats = { ...(npc.stats || {}) };
                                        statsToDelete.forEach(key => delete newNpcStats[key]);
                                        statsToUpdate.forEach(s => { newNpcStats[s.name] = { description: s.description, effect: s.effect, source: s.source, cure: s.cure, type: s.type, duration: s.duration }; });
                                        return { ...npc, stats: Object.keys(newNpcStats).length > 0 ? newNpcStats : undefined };
                                    }
                                    return npc;
                                });
                            }
                            return newState;
                        });
                    }
                })();
                refinePromises.push(promise);
            }

            await Promise.all(refinePromises);
            setLastFailedAction(null);

        } catch (e: any) {
             handleApiError(e, { type: 'refineStats', payload: { target, scopes } });
        } finally {
            setIsLoading(false);
        }
    }, [gameState, settingsHook.geminiService]);

    const handleReconstructEntity = useCallback(async (target: EntityTarget, directive: string, newPersonality?: string, options = { isRetry: false }) => {
        if (!options.isRetry) {
            setLastFailedAction(null);
            retryAttemptRef.current = 0;
        }

        const geminiService = settingsHook.geminiService;
        if (!gameState || !geminiService) return;

        setIsLoading(true);
        setError(null);
        setRecentlyUpdatedPlayerStats(new Set());
        setRecentlyUpdatedNpcStats(new Map());

        try {
            const targetIsPlayer = target === 'PLAYER';
            const targetNpc = !targetIsPlayer ? gameState.npcs.find(npc => npc.id === target) : null;
            
            if (!targetIsPlayer && !targetNpc) {
                throw new Error(`Invalid target for reconstruction: ${target}`);
            }

            const changes = await storytellerService.reconstructEntity(
                gameState,
                target,
                directive,
                newPersonality,
                geminiService
            );
            
            const allChangedKeys = new Set([
                ...(changes.statsToUpdate?.map(s => s.name) || []),
                ...(changes.statsToDelete || [])
            ]);

            setGameState(prevState => {
                if (!prevState) return null;
                let newState = { ...prevState };

                if (targetIsPlayer) {
                    let newPlayerStats = { ...newState.playerStats };
                    
                    changes.statsToDelete?.forEach(key => delete newPlayerStats[key]);
                    
                    changes.statsToUpdate?.forEach(s => {
                        const { name, ...rest } = s;
                        newPlayerStats[name] = rest;
                    });
                    
                    newState.playerStats = newPlayerStats;
                    
                    const newOrder = Object.keys(newPlayerStats).sort((a, b) => a.localeCompare(b));
                    newState.playerStatOrder = newOrder;
                    
                    setRecentlyUpdatedPlayerStats(allChangedKeys);

                } else if (targetNpc) {
                    newState.npcs = newState.npcs.map(npc => {
                        if (npc.id === target) {
                            let newNpcStats = { ...(npc.stats || {}) };
                            
                            changes.statsToDelete?.forEach(key => delete newNpcStats[key]);
                            changes.statsToUpdate?.forEach(s => { 
                                const { name, ...rest } = s;
                                newNpcStats[name] = rest;
                            });
                            
                            setRecentlyUpdatedNpcStats(prev => {
                                const newMap = new Map(prev);
                                newMap.set(npc.id, allChangedKeys);
                                return newMap;
                            });

                            const updatedNpc = { ...npc, stats: Object.keys(newNpcStats).length > 0 ? newNpcStats : undefined };
                            if (newPersonality && newPersonality.trim()) {
                                updatedNpc.personality = newPersonality.trim();
                            }
                            return updatedNpc;
                        }
                        return npc;
                    });
                }
                return newState;
            });
            
            setLastFailedAction(null);

        } catch (e: any) {
            handleApiError(e, { type: 'reconstructEntity', payload: { target, directive, newPersonality } });
        } finally {
            setIsLoading(false);
        }
    }, [gameState, settingsHook.geminiService]);
    
    const handleSanitizeGameState = useCallback(async (options = { isRetry: false }) => {
        if (!options.isRetry) {
            setLastFailedAction(null);
            retryAttemptRef.current = 0;
        }

        const geminiService = settingsHook.geminiService;
        if (!gameState || !geminiService) return;

        setIsLoading(true);
        setError(null);
        setRecentlyUpdatedPlayerStats(new Set());
        setRecentlyUpdatedNpcStats(new Map());
        
        try {
            const { playerStatChanges, npcUpdates, sanitizedPlotChronicle } = await storytellerService.sanitizeGameState(gameState, geminiService);

            setGameState(prevState => {
                if (!prevState) return null;

                // Apply player stat changes
                let newPlayerStats = { ...prevState.playerStats };
                playerStatChanges.statsToDelete?.forEach(key => delete newPlayerStats[key]);
                playerStatChanges.statsToUpdate?.forEach(s => {
                    const { name, ...rest } = s;
                    newPlayerStats[name] = rest;
                });
                const playerStatOrder = Object.keys(newPlayerStats).sort((a, b) => a.localeCompare(b));

                // Apply NPC stat changes
                const npcUpdatesMap = new Map(npcUpdates.map(u => [u.id, u.statsChanges]));
                const newNpcs = prevState.npcs.map(npc => {
                    if (npcUpdatesMap.has(npc.id)) {
                        const changes = npcUpdatesMap.get(npc.id)!;
                        let newNpcStats = { ...(npc.stats || {}) };
                        changes.statsToDelete?.forEach(key => delete newNpcStats[key]);
                        changes.statsToUpdate?.forEach(s => {
                            const { name, ...rest } = s;
                            newNpcStats[name] = rest;
                        });
                        return { ...npc, stats: Object.keys(newNpcStats).length > 0 ? newNpcStats : undefined };
                    }
                    return npc;
                });

                return {
                    ...prevState,
                    playerStats: newPlayerStats,
                    playerStatOrder: playerStatOrder,
                    npcs: newNpcs,
                    plotChronicle: sanitizedPlotChronicle,
                };
            });
            
            setLastFailedAction(null);

        } catch(e: any) {
             handleApiError(e, { type: 'sanitizeGameState', payload: {} });
        } finally {
            setIsLoading(false);
        }
    }, [gameState, settingsHook.geminiService]);

    return {
        gameState,
        isLoading,
        error,
        handlePlayerChoice,
        initializeGame,
        lastTurnTokenCount,
        totalTokenCount,
        triggerSaveToFile,
        skillToLearn,
        confirmLearnSkill,
        declineLearnSkill,
        manuallyAcquireSkill,
        createPowerFromDescription,
        toggleNpcProtection,
        reorderNpc,
        npcToDelete,
        requestNpcDeletion,
        confirmNpcDeletion,
        cancelNpcDeletion,
        skillToDelete,
        requestSkillDeletion,
        confirmSkillDeletion,
        cancelSkillDeletion,
        editingAbility,
        requestAbilityEdit,
        confirmAbilityEdit,
        cancelAbilityEdit,
        recentlyUpdatedPlayerStats,
        recentlyUpdatedNpcStats,
        triggerRetry,
        canRetry,
        canRewrite,
        canCorrect,
        handleUpdateStat,
        handleDeleteStat,
        handleCreateStat,
        updateAiSettings,
        updateNarrativePerspective,
        handleMassDeleteStats,
        handleRefineStats,
        handleRewriteTurn,
        handleCorrectTurn,
        handleReconstructEntity,
        handleSanitizeGameState,
    };
}
