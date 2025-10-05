
import { Type } from '@google/genai';

// Schema for a single ability within a skill set
export const abilitySchema = {
    type: Type.OBJECT,
    properties: {
        name: { type: Type.STRING, description: "Tên của chiêu thức (ví dụ: 'Khai Môn')." },
        description: { type: Type.STRING, description: "Mô tả chi tiết về tác dụng và hậu quả của chiêu thức này." }
    },
    required: ['name', 'description']
};

// Schema for a skill set
export const skillSchema = {
    type: Type.OBJECT,
    properties: {
        name: { type: Type.STRING, description: "Tên của bộ kỹ năng (ví dụ: 'Bát Môn Độn Giáp')." },
        description: { type: Type.STRING, description: "Mô tả tổng quan về bộ kỹ năng này." },
        abilities: {
            type: Type.ARRAY,
            description: "Danh sách các chiêu thức hoặc khả năng riêng lẻ trong bộ kỹ năng.",
            items: abilitySchema
        }
    },
    required: ['name', 'description', 'abilities']
};


// Schema for a single detailed character stat object (V2.0).
export const characterStatSchema = {
    type: Type.OBJECT,
    properties: {
        name: { 
            type: Type.STRING, 
            description: "Tên tường minh, duy nhất của trạng thái. Ví dụ: 'Gãy tay phải', 'Trúng độc nhẹ', 'Linh cảm nguy hiểm'." 
        },
        description: {
            type: Type.STRING,
            description: "Mô tả ngắn gọn về trạng thái. (Bị làm sao?). Ví dụ: 'Xương cẳng tay phải bị gãy do một cú đánh mạnh.'"
        },
        effect: {
            type: Type.STRING,
            description: "Mô tả ngắn gọn ảnh hưởng của trạng thái này đến nhân vật. (Ảnh hưởng như thế nào?). Ví dụ: 'Không thể sử dụng tay phải cho các hành động phức tạp, giảm 50% hiệu quả khi dùng vũ khí hai tay.'"
        },
        source: {
            type: Type.STRING,
            description: "Mô tả ngắn gọn nguồn gốc gây ra trạng thái này. (Do ai hoặc việc gì?). Ví dụ: 'Do Lính Gác gây ra trong cuộc ẩu đả.'"
        },
        cure: {
            type: Type.STRING,
            description: "Mô tả ngắn gọn cách chữa trị. (Cách chữa trị?). Nếu không có, ghi 'Không có'. Ví dụ: 'Cần nẹp lại và sử dụng thuốc chữa thương cao cấp. Tự hồi phục sau 10 lượt.'"
        },
        type: {
            type: Type.STRING,
            description: "Phân loại trạng thái để tô màu và phân nhóm trong UI.",
            enum: ['GOOD', 'BAD', 'INJURY', 'NEUTRAL', 'SPECIAL', 'NSFW', 'KNOWLEDGE']
        },
        duration: {
            type: Type.INTEGER,
            description: "TÙY CHỌN: Số lượt tồn tại. Với các trạng thái INJURY/BAD, đây là 'thời gian ân hạn' trước khi nó tiến triển xấu đi. Bỏ trống nếu là vĩnh viễn."
        }
    },
    required: ['name', 'description', 'effect', 'source', 'cure', 'type']
};

// Schema for a delta update of character stats.
export const statChangesSchema = {
    type: Type.OBJECT,
    description: "Một đối tượng chứa các thay đổi về trạng thái.",
    properties: {
        statsToUpdate: {
            type: Type.ARRAY,
            description: "Một mảng chứa các trạng thái cần thêm mới hoặc cập nhật. Nếu một trạng thái có 'name' đã tồn tại, nó sẽ được ghi đè.",
            items: characterStatSchema
        },
        statsToDelete: {
            type: Type.ARRAY,
            description: "Một mảng CHỈ chứa tên (dạng chuỗi) của các trạng thái cần xóa bỏ.",
            items: { type: Type.STRING }
        }
    }
};


// A sub-schema for the payload of an NPC update, excluding creative text.
export const npcUpdatePayloadCoreSchema = {
    type: Type.OBJECT,
    description: "Dữ liệu của NPC. Khi action là 'CREATE', payload phải chứa đầy đủ. Khi là 'UPDATE', chỉ chứa các trường thay đổi.",
    properties: {
        name: { type: Type.STRING, description: "Tên riêng của nhân vật. Tên phải phù hợp với bối cảnh và lai lịch nhân vật. AI sẽ tự quyết định phong cách tên (ví dụ: Anh, Nhật, Hán Việt...)." },
        gender: { type: Type.STRING },
        personality: { type: Type.STRING, description: "Tính cách cốt lõi của NPC. BẮT BUỘC phải có khi tạo mới ('CREATE'), và không được thay đổi khi cập nhật ('UPDATE')." },
        relationship: { type: Type.STRING, description: "Mối quan hệ GỐC với người chơi (ví dụ: 'Chị dâu', 'Kẻ thù'). BẮT BUỘC phải có khi tạo mới ('CREATE'), và TUYỆT ĐỐI KHÔNG được thay đổi khi cập nhật ('UPDATE')." },
        isProtected: { type: Type.BOOLEAN, description: "Trạng thái bảo vệ NPC khỏi bị xóa bởi AI. Bạn không được thay đổi giá trị này trừ khi được yêu cầu." },
        statsChanges: {
            ...statChangesSchema,
            description: "Các thay đổi (thêm, cập nhật, xóa) đối với trạng thái của NPC. Các trạng thái không được đề cập sẽ được giữ nguyên."
        }
    }
};

// Unified schema for the Core Logic AI (Request 1)
export const coreLogicSchema = {
    type: Type.OBJECT,
    properties: {
        storyText: {
            type: Type.STRING,
            description: "Phần tiếp theo của câu chuyện, mô tả kết quả hành động của người chơi. Viết một cách lôi cuốn, văn học."
        },
        summaryText: {
            type: Type.STRING,
            description: "Tóm tắt lại toàn bộ nội dung của trường 'storyText' vừa viết trong MỘT câu duy nhất. Câu tóm tắt này sẽ được dùng cho Biên Niên Ký."
        },
        omniscientInterlude: {
            type: Type.OBJECT,
            description: "TÙY CHỌN: Nếu quy tắc 'Nhãn Quan Toàn Tri' được kích hoạt và có một sự kiện quan trọng xảy ra ngoài tầm hiểu biết của nhân vật chính, hãy sử dụng trường này để mô tả nó. Nếu không, hãy bỏ qua.",
            properties: {
                title: { type: Type.STRING, description: "Tiêu đề ngắn gọn cho đoạn cắt cảnh. Ví dụ: 'Tại một nơi khác...', 'Trong tâm trí Lạc Thần...'." },
                text: { type: Type.STRING, description: "Nội dung của đoạn cắt cảnh toàn tri." }
            },
            required: ['title', 'text']
        },
        choices: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Một mảng gồm chính xác 8 lựa chọn hành động tiếp theo cho người chơi."
        },
        playerStatChanges: {
            ...statChangesSchema,
            description: "Các thay đổi (thêm, cập nhật, xóa) đối với trạng thái của người chơi. Các trạng thái không được đề cập sẽ được giữ nguyên."
        },
        npcUpdates: {
            type: Type.ARRAY,
            description: "Một mảng các chỉ thị để quản lý thông tin logic của NPC (không bao gồm status và summary). Luôn tuân thủ Quy tắc Quản lý NPC.",
            items: {
                type: Type.OBJECT,
                properties: {
                    action: { type: Type.STRING, description: "Hành động cần thực hiện: 'CREATE', 'UPDATE', hoặc 'DELETE'." },
                    id: { type: Type.STRING, description: "ID độc nhất, dạng snake_case, không dấu, viết thường, được tạo từ tên riêng. ID này là vĩnh viễn." },
                    payload: npcUpdatePayloadCoreSchema
                },
                required: ['action', 'id']
            }
        },
        playerSkills: {
            type: Type.ARRAY,
            description: "Một mảng các bộ kỹ năng của người chơi, được phân tích từ chuỗi văn bản 'Kỹ năng khởi đầu'. Chỉ được trả về trong lượt đầu tiên của game.",
            items: skillSchema
        },
        newlyAcquiredSkill: {
            ...skillSchema,
            description: "QUAN TRỌNG: Nếu câu chuyện vừa viết tạo ra một cơ hội rõ ràng để người chơi học một kỹ năng mới (ví dụ: nhặt được bí kíp, được truyền thụ, lĩnh ngộ), hãy tạo một đối tượng kỹ năng đầy đủ (tên, mô tả, các chiêu thức ban đầu) và đặt nó vào đây. Nếu không, hãy BỎ QUA trường này.",
        },
        presentNpcIds: {
            type: Type.ARRAY,
            description: "QUAN TRỌNG: Một mảng các ID của TẤT CẢ NPC thực sự có mặt vật lý trong cảnh truyện vừa viết. KHÔNG bao gồm NPC chỉ được nhắc đến tên. Nếu không có NPC nào, trả về một mảng RỖNG.",
            items: { type: Type.STRING }
        }
    },
    required: ['storyText', 'summaryText', 'choices', 'playerStatChanges', 'npcUpdates', 'presentNpcIds']
};

// Schema for the World Turn AI response
export const worldTurnSchema = {
    type: Type.OBJECT,
    properties: {
        worldTurnNpcUpdates: {
            type: Type.ARRAY,
            description: "Một mảng các chỉ thị để cập nhật thông tin logic của các NPC 'ngoài màn hình'.",
            items: {
                type: Type.OBJECT,
                properties: {
                    action: { type: Type.STRING, description: "Hành động cần thực hiện: 'UPDATE' hoặc 'DELETE'." },
                    id: { type: Type.STRING, description: "ID độc nhất của NPC." },
                    payload: npcUpdatePayloadCoreSchema
                },
                required: ['action', 'id']
            }
        },
        worldTurnInterlude: {
            type: Type.OBJECT,
            description: "BẮT BUỘC: Một đoạn cắt cảnh tóm tắt các sự kiện quan trọng nhất đã xảy ra 'ngoài màn hình' để thông báo cho người chơi.",
            properties: {
                title: { type: Type.STRING, description: "Tiêu đề cho đoạn cắt cảnh. BẮT BUỘC phải là 'Dòng Chảy Vận Mệnh'." },
                text: { type: Type.STRING, description: "Nội dung của đoạn cắt cảnh, mô tả các sự kiện quan trọng nhất." }
            },
            required: ['title', 'text']
        }
    },
    required: ['worldTurnNpcUpdates', 'worldTurnInterlude']
};

// Schema for the Data Sanitization response
export const sanitizedGameStateSchema = {
    type: Type.OBJECT,
    properties: {
        playerStatChanges: {
            ...statChangesSchema,
            description: "Toàn bộ thuộc tính của người chơi, được viết lại bằng ngôn ngữ SFW."
        },
        npcUpdates: {
            type: Type.ARRAY,
            description: "Một mảng chứa các cập nhật cho TOÀN BỘ NPC trong game.",
            items: {
                type: Type.OBJECT,
                properties: {
                    id: { type: Type.STRING, description: "ID của NPC được cập nhật." },
                    statsChanges: {
                         ...statChangesSchema,
                         description: "Toàn bộ thuộc tính của NPC này, được viết lại bằng ngôn ngữ SFW."
                    }
                },
                required: ['id', 'statsChanges']
            }
        },
        sanitizedPlotChronicle: { 
            type: Type.STRING,
            description: "Toàn bộ Biên Niên Sử Cốt Truyện, được viết lại bằng ngôn ngữ SFW."
        }
    },
    required: ['playerStatChanges', 'npcUpdates', 'sanitizedPlotChronicle']
};