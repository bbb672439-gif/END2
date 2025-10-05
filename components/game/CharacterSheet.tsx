import React from 'react';
import { CharacterStats, CharacterStat, Skill, StatType } from '../../types';
import { PlusIcon } from '../icons/PlusIcon';

interface CharacterSheetProps {
    stats: CharacterStats;
    playerStatOrder: string[];
    onStatClick: (stat: CharacterStat & { name: string }) => void;
    isLoading: boolean;
    recentlyUpdatedStats: Set<string>;
    onOpenCreateStatModal: () => void;
}

const getStatColor = (type: StatType): string => {
  switch (type) {
    case StatType.GOOD: return 'border-green-400 bg-green-900/50 hover:bg-green-800/60 text-green-200';
    case StatType.BAD: return 'border-red-400 bg-red-900/50 hover:bg-red-800/60 text-red-200';
    case StatType.INJURY: return 'border-orange-400 bg-orange-900/50 hover:bg-orange-800/60 text-orange-200';
    case StatType.NSFW: return 'border-pink-400 bg-pink-900/50 hover:bg-pink-800/60 text-pink-200';
    case StatType.SPECIAL: return 'border-violet-400 bg-indigo-950/60 hover:bg-violet-950/80 text-violet-200';
    case StatType.KNOWLEDGE: return 'border-blue-400 bg-blue-900/50 hover:bg-blue-800/60 text-blue-200';
    case StatType.NEUTRAL:
    default:
        return 'border-gray-500 bg-gray-800/50 hover:bg-gray-700/60 text-gray-300';
  }
};

const StatTag: React.FC<{
    name: string;
    stat: CharacterStat;
    isHighlighted: boolean;
    onClick: () => void;
    disabled: boolean;
}> = ({ name, stat, isHighlighted, onClick, disabled }) => {
    const colorClasses = getStatColor(stat.type);
    const highlightClass = isHighlighted ? 'animate-flash' : '';
    const cleanName = name.replace(/\[HN\]/g, '').replace(/\[\/HN\]/g, '');


    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className={`w-full text-left px-3 py-1.5 border rounded-md text-sm font-semibold transition-all duration-200 ease-in-out ${colorClasses} ${highlightClass} disabled:opacity-50 disabled:cursor-not-allowed`}
            title={disabled ? '' : `Nhấn để xem chi tiết về "${cleanName}"`}
        >
            <span className="break-words">{cleanName}</span>
        </button>
    );
};

const CharacterSheet: React.FC<CharacterSheetProps> = ({ stats, playerStatOrder, onStatClick, isLoading, recentlyUpdatedStats, onOpenCreateStatModal }) => {
    const orderedStats = playerStatOrder && playerStatOrder.length > 0 ? playerStatOrder : Object.keys(stats);
    
    const allStats = orderedStats
        .map(key => ({ ...stats[key], name: key }))
        .filter(stat => stat.description); // Filter out old/malformed stats

    const regularStatuses = allStats.filter(stat => 
        stat.type !== StatType.SPECIAL && stat.type !== StatType.KNOWLEDGE
    );
    const specialAttributes = allStats.filter(stat => stat.type === StatType.SPECIAL);
    const knowledgeEntries = allStats.filter(stat => stat.type === StatType.KNOWLEDGE);

    return (
        <div className="h-full flex flex-col">
            <header className="flex justify-between items-center p-4 border-b-2 border-[#3a2d47] flex-shrink-0">
                <div className="flex-1"></div> {/* Spacer */}
                <h2 className="text-xl font-bold text-center text-white" style={{textShadow: '0 0 5px rgba(224, 37, 133, 0.7)'}}>
                    Thông Tin Nhân Vật
                </h2>
                <div className="flex-1 text-right">
                    <button
                        onClick={onOpenCreateStatModal}
                        disabled={isLoading}
                        className="arcane-creator-btn"
                        title="Tạo thuộc tính mới"
                    >
                        [+ Thêm Mới]
                    </button>
                </div>
            </header>
            <div className="flex-grow min-h-0 flex flex-col">
                <div className="h-[45%] min-h-0 p-2 flex flex-col border-b border-solid border-[#3a2d47]">
                    <h3 className="flex-shrink-0 text-center font-rajdhani uppercase text-sm text-[#a08cb6] mb-2 px-2">Trạng thái Nhân vật</h3>
                    <div className="flex-grow overflow-y-auto pr-1 space-y-2 custom-scrollbar">
                         {regularStatuses.length > 0 ? (
                            regularStatuses.map(stat => (
                                <StatTag
                                    key={stat.name}
                                    name={stat.name}
                                    stat={stat}
                                    isHighlighted={recentlyUpdatedStats.has(stat.name)}
                                    onClick={() => onStatClick(stat)}
                                    disabled={isLoading}
                                />
                            ))
                        ) : (
                             <p className="text-center text-xs text-gray-500 pt-4">Không có trạng thái nào.</p>
                        )}
                    </div>
                </div>
                <div className="h-[30%] min-h-0 p-2 flex flex-col border-b border-solid border-[#3a2d47]">
                     <h3 className="flex-shrink-0 text-center font-rajdhani uppercase text-sm text-[#a08cb6] mb-2 px-2">Năng lực & Vật phẩm Đặc biệt</h3>
                     <div className="flex-grow overflow-y-auto pr-1 space-y-2 custom-scrollbar">
                        {specialAttributes.length > 0 ? (
                            specialAttributes.map(stat => (
                                <StatTag
                                    key={stat.name}
                                    name={stat.name}
                                    stat={stat}
                                    isHighlighted={recentlyUpdatedStats.has(stat.name)}
                                    onClick={() => onStatClick(stat)}
                                    disabled={isLoading}
                                />
                            ))
                        ) : (
                            <p className="text-center text-xs text-gray-500 pt-4">Không có năng lực hay vật phẩm đặc biệt nào.</p>
                        )}
                    </div>
                </div>
                 <div className="h-[25%] min-h-0 p-2 flex flex-col">
                     <h3 className="flex-shrink-0 text-center font-rajdhani uppercase text-sm text-[#a08cb6] mb-2 px-2">Tri thức & Nhận thức</h3>
                     <div className="flex-grow overflow-y-auto pr-1 space-y-2 custom-scrollbar">
                        {knowledgeEntries.length > 0 ? (
                            knowledgeEntries.map(stat => (
                                <StatTag
                                    key={stat.name}
                                    name={stat.name}
                                    stat={stat}
                                    isHighlighted={recentlyUpdatedStats.has(stat.name)}
                                    onClick={() => onStatClick(stat)}
                                    disabled={isLoading}
                                />
                            ))
                        ) : (
                            <p className="text-center text-xs text-gray-500 pt-4">Chưa có thông tin hay nhận thức đặc biệt nào.</p>
                        )}
                    </div>
                </div>
            </div>
             <style>{`
                @keyframes flash { 
                    0%, 100% { box-shadow: 0 0 2px rgba(255, 191, 0, 0.4); } 
                    50% { box-shadow: 0 0 10px 3px rgba(255, 191, 0, 0.8); }
                }
                .animate-flash { animation: flash 1.5s ease-in-out infinite; }

                .arcane-creator-btn {
                    font-family: 'Rajdhani', sans-serif;
                    color: #a08cb6;
                    background-color: transparent;
                    border: 1px solid transparent;
                    padding: 4px 8px;
                    border-radius: 4px;
                    font-size: 0.9rem;
                    font-weight: 600;
                    transition: all 0.3s ease;
                    text-shadow: 0 0 3px rgba(160, 140, 182, 0.5);
                }
                .arcane-creator-btn:hover {
                    color: #e02585;
                    border-color: #e02585;
                    text-shadow: 0 0 8px rgba(224, 37, 133, 0.7);
                }
             `}</style>
        </div>
    );
};

export default CharacterSheet;