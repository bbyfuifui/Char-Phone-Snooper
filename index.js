import { extension_settings, getContext } from "../../../extensions.js";
import { saveSettingsDebounced, eventSource, event_types } from "../../../../script.js";

const extensionName = "char-phone-snooper";
const extensionFolderPath = `scripts/extensions/third-party/${extensionName}`;

// 🚨 เพิ่ม search_history เข้ามาในค่าเริ่มต้น
const defaultSettings = { enabled: false, diaries: {}, npc_chats: {}, bank_tx: {}, search_history: {} };
let inputPasscode = "";
const mockCorrectPasscode = "1234"; 
let currentSnoopCharId = null; 
let currentChatId = null; 
let currentViewingNpc = null; 
const startingBalance = 50000; 

async function loadSettings() {
    extension_settings[extensionName] = extension_settings[extensionName] || {};
    if (Object.keys(extension_settings[extensionName]).length === 0) Object.assign(extension_settings[extensionName], defaultSettings);
    if (!extension_settings[extensionName].diaries) extension_settings[extensionName].diaries = {};
    if (!extension_settings[extensionName].npc_chats) extension_settings[extensionName].npc_chats = {};
    if (!extension_settings[extensionName].bank_tx) extension_settings[extensionName].bank_tx = {};
    if (!extension_settings[extensionName].search_history) extension_settings[extensionName].search_history = {}; // 🚨
    $("#phone_snooper_enabled").prop("checked", extension_settings[extensionName].enabled);
}

function onCheckboxChange(event) {
    extension_settings[extensionName].enabled = Boolean($(event.target).prop("checked"));
    saveSettingsDebounced();
}

function updatePhoneClock() {
    const now = new Date();
    $(".snooper-real-time-clock").text(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
}

function updateCharacterData() {
    const context = getContext();
    currentSnoopCharId = context.characterId;
    currentChatId = context.chatId;

    if (currentSnoopCharId && context.characters[currentSnoopCharId]) {
        const char = context.characters[currentSnoopCharId];
        $(".snooper_chat_name").text(char.name);
        $(".snooper_chat_avatar").attr("src", `/characters/${char.avatar}`);
        $(".snooper-npc-status").text("Online").css("color", "#8e8e93");
        renderDiary(); renderChatList(); renderBankApp(); renderSafariApp();
    } else {
        $(".snooper_chat_name").text("No Contact");
        $(".snooper_chat_avatar").attr("src", "img/flappy.png");
        $(".snooper-npc-status").text("Offline").css("color", "#c7c7cc");
        $("#snooper_diary_feed, #snooper_chat_list_body, #snooper_bank_tx_list, #snooper_safari_history_list").html('<div style="text-align:center; margin-top: 50px; color: #999;">กรุณาเปิดแชทกับตัวละครก่อนครับ</div>');
    }
}

function onChatChanged() {
    const context = getContext();
    currentSnoopCharId = context.characterId; currentChatId = context.chatId;
    if ($("#snooper_phone_modal").is(":visible")) {
        updateCharacterData();
        if ($("#snooper_chat_room_screen").is(":visible") && currentViewingNpc) renderChatRoom(currentViewingNpc);
    }
}

function onMessageDeleted() {
    const context = getContext();
    if (!currentChatId) return;
    if (context.chat && context.chat.length <= 1) {
        extension_settings[extensionName].diaries[currentChatId] = [];
        extension_settings[extensionName].npc_chats[currentChatId] = {};
        extension_settings[extensionName].bank_tx[currentChatId] = [];
        extension_settings[extensionName].search_history[currentChatId] = []; // 🚨
        saveSettingsDebounced();
        if ($("#snooper_phone_modal").is(":visible")) updateCharacterData();
    }
}

function saveDiaryEntry(chatId, text) { 
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const dateStr = now.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
    if (!extension_settings[extensionName].diaries[chatId]) extension_settings[extensionName].diaries[chatId] = [];
    extension_settings[extensionName].diaries[chatId].unshift({ date: dateStr, time: timeStr, text: text });
    saveSettingsDebounced();
}

function saveNpcChat(chatId, targetNpc, text, isSender) { 
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (!extension_settings[extensionName].npc_chats[chatId]) extension_settings[extensionName].npc_chats[chatId] = {};
    if (!extension_settings[extensionName].npc_chats[chatId][targetNpc]) extension_settings[extensionName].npc_chats[chatId][targetNpc] = [];
    extension_settings[extensionName].npc_chats[chatId][targetNpc].push({ time: timeStr, text: text, is_sender: isSender });
    saveSettingsDebounced();
}

function saveBankTx(chatId, amount, detail) {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const dateStr = now.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
    if (!extension_settings[extensionName].bank_tx[chatId]) extension_settings[extensionName].bank_tx[chatId] = [];
    extension_settings[extensionName].bank_tx[chatId].unshift({ date: dateStr, time: timeStr, amount: parseFloat(amount), detail: detail });
    saveSettingsDebounced();
}

// 🚨 ฟังก์ชันใหม่: บันทึกการค้นหาเว็บ 🚨
function saveSearchHistory(chatId, query) {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const dateStr = now.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
    if (!extension_settings[extensionName].search_history[chatId]) extension_settings[extensionName].search_history[chatId] = [];
    
    extension_settings[extensionName].search_history[chatId].unshift({ date: dateStr, time: timeStr, query: query });
    saveSettingsDebounced();
}

function onMessageReceived() {
    if (!extension_settings[extensionName].enabled) return;
    const context = getContext();
    currentSnoopCharId = context.characterId; currentChatId = context.chatId;
    if (!currentChatId || !context.chat || context.chat.length === 0) return;
    
    const lastMes = context.chat[context.chat.length - 1];
    if (lastMes.is_user) return; 

    const text = lastMes.mes; const charName = context.characters[currentSnoopCharId]?.name || "ตัวละคร";
    let foundDiary = false, foundChat = false, foundBank = false, foundSearch = false;
    let lastNpcName = "", receivedChatName = "", lastBankDetail = "", lastSearchQuery = "";

    let match;
    const diaryRegex = /<diary>([\s\S]*?)<\/diary>/g;
    while ((match = diaryRegex.exec(text)) !== null) { if (match[1].trim()) { saveDiaryEntry(currentChatId, match[1].trim()); foundDiary = true; } }
    
    const chatToRegex = /<chat to="([^"]+)">([\s\S]*?)<\/chat>/g;
    while ((match = chatToRegex.exec(text)) !== null) {
        const targetNpc = match[1].trim(); const chatText = match[2].trim();
        if (targetNpc && chatText) { saveNpcChat(currentChatId, targetNpc, chatText, true); foundChat = true; lastNpcName = targetNpc; }
    }

    const chatFromRegex = /<chat from="([^"]+)">([\s\S]*?)<\/chat>/g;
    while ((match = chatFromRegex.exec(text)) !== null) {
        const senderNpc = match[1].trim(); const chatText = match[2].trim();
        if (senderNpc && chatText) { saveNpcChat(currentChatId, senderNpc, chatText, false); foundChat = true; lastNpcName = senderNpc; receivedChatName = senderNpc; }
    }

    const bankRegex = /<bank\s+amount="([^"]+)"\s+detail="([^"]+)"><\/bank>/g;
    while ((match = bankRegex.exec(text)) !== null) {
        const amount = match[1].trim(); const detail = match[2].trim();
        if (amount && detail && !isNaN(amount)) { saveBankTx(currentChatId, amount, detail); foundBank = true; lastBankDetail = detail; }
    }

    // 🚨 ดักจับแท็ก Search 🚨
    const searchRegex = /<search>([\s\S]*?)<\/search>/g;
    while ((match = searchRegex.exec(text)) !== null) {
        const query = match[1].trim();
        if (query) { saveSearchHistory(currentChatId, query); foundSearch = true; lastSearchQuery = query; }
    }
    
    if (foundDiary) toastr.info(`📝 <b>${charName}</b> ได้อัปเดตไดอารี่ลับ!`, "System Alert", { timeOut: 5000 });
    if (foundChat) {
        if (receivedChatName) toastr.info(`💬 <b>${receivedChatName}</b> ส่งข้อความหา <b>${charName}</b>!`, "System Alert", { timeOut: 6000 });
        else toastr.warning(`💬 <b>${charName}</b> แอบส่งข้อความหา <b>${lastNpcName}</b>!`, "System Alert", { timeOut: 6000 });
    }
    if (foundBank) {
        toastr.success(`💸 มีความเคลื่อนไหวในบัญชี: <b>${lastBankDetail}</b>!`, "Bank Alert", { timeOut: 6000 });
        if ($("#snooper_bank_screen").is(":visible")) renderBankApp();
    }
    if (foundSearch) {
        toastr.info(`🔍 <b>${charName}</b> แอบค้นหาเว็บ: <b>${lastSearchQuery}</b>`, "System Alert", { timeOut: 6000 });
        if ($("#snooper_safari_screen").is(":visible")) renderSafariApp();
    }
    
    if ($("#snooper_diary_screen").is(":visible")) renderDiary();
    if ($("#snooper_chat_screen").is(":visible")) renderChatList();
    if ($("#snooper_chat_room_screen").is(":visible") && currentViewingNpc === lastNpcName) renderChatRoom(lastNpcName);
}

// 🚨 ฟังก์ชันแสดงผลแอป Safari 🚨
function renderSafariApp() {
    if (!currentChatId) return;
    const historyList = extension_settings[extensionName].search_history[currentChatId] || [];
    const $list = $("#snooper_safari_history_list"); $list.empty();

    if (historyList.length === 0) { $list.html('<div style="text-align:center; margin-top: 50px; color: #999;">No History</div>'); return; }

    historyList.forEach(entry => {
        $list.append(`
            <div class="safari-history-item">
                <div class="safari-history-icon"><i class="fa-solid fa-magnifying-glass"></i></div>
                <div class="safari-history-text">
                    <div class="safari-history-query">${entry.query}</div>
                    <div class="safari-history-time">${entry.date} - ${entry.time}</div>
                </div>
            </div>
        `);
    });
}

function renderBankApp() {
    if (!currentChatId) return;
    const txList = extension_settings[extensionName].bank_tx[currentChatId] || [];
    const $list = $("#snooper_bank_tx_list"); $list.empty();
    let currentBalance = startingBalance;
    txList.forEach(tx => { currentBalance += tx.amount; });
    $("#snooper_bank_balance_amount").text(currentBalance.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2}));

    if (txList.length === 0) { $list.html('<div style="text-align:center; margin-top: 30px; color: #999;">No Transactions</div>'); return; }

    txList.forEach(tx => {
        const isExpense = tx.amount < 0;
        const amountColor = isExpense ? "#ff3b30" : "#34c759";
        const amountPrefix = isExpense ? "" : "+";
        const icon = isExpense ? "fa-arrow-up" : "fa-arrow-down";
        $list.append(`<div class="bank-tx-item"><div class="bank-tx-icon" style="color: ${amountColor}; background: ${amountColor}22;"><i class="fa-solid ${icon}"></i></div><div class="bank-tx-info"><div class="bank-tx-detail">${tx.detail}</div><div class="bank-tx-datetime">${tx.date} ${tx.time}</div></div><div class="bank-tx-amount" style="color: ${amountColor};">${amountPrefix}${tx.amount.toLocaleString('th-TH', {minimumFractionDigits: 2})} ฿</div></div>`);
    });
}

function renderChatList() {
    if (!currentChatId) return;
    const chats = extension_settings[extensionName].npc_chats[currentChatId] || {}; 
    const $list = $("#snooper_chat_list_body"); $list.empty();
    const npcNames = Object.keys(chats);
    if (npcNames.length === 0) { $list.html('<div style="text-align:center; margin-top: 50px; color: #999;">No Messages</div>'); return; }

    npcNames.forEach(npc => {
        const messages = chats[npc]; const lastMsg = messages[messages.length - 1];
        const preview = lastMsg.text.length > 30 ? lastMsg.text.substring(0, 30) + "..." : lastMsg.text;
        const prefix = lastMsg.is_sender ? "You: " : ""; 
        const $item = $(`<div class="chat-list-item"><div class="chat-list-avatar"><i class="fa-solid fa-user"></i></div><div class="chat-list-info"><div class="chat-list-header"><span class="chat-list-name">${npc}</span><span class="chat-list-time">${lastMsg.time}</span></div><div class="chat-list-preview">${prefix}${preview}</div></div></div>`);
        $item.on("click", () => openChatRoom(npc)); $list.append($item);
    });
}

function openChatRoom(npcName) {
    currentViewingNpc = npcName; $("#snooper_chat_room_title").text(npcName); renderChatRoom(npcName);
    $("#snooper_chat_screen").hide(); $("#snooper_chat_room_screen").fadeIn(150);
}

function renderChatRoom(npcName) {
    const chats = extension_settings[extensionName].npc_chats[currentChatId]?.[npcName] || []; 
    const $room = $("#snooper_chat_room_messages"); $room.empty();
    chats.forEach(msg => {
        const rowClass = msg.is_sender ? "sent" : "received";
        $room.append(`<div class="chat-bubble-row ${rowClass}"><div class="chat-bubble-wrapper"><div class="chat-bubble">${msg.text}</div></div></div>`);
    });
    $room.scrollTop($room[0].scrollHeight);
}

function renderDiary() {
    if (!currentChatId) return;
    const diaries = extension_settings[extensionName].diaries[currentChatId] || []; 
    const $feed = $("#snooper_diary_feed"); $feed.empty();
    if (diaries.length === 0) { $feed.html('<div style="text-align:center; margin-top: 50px; color: #999;">No Entries</div>'); return; }
    diaries.forEach(entry => {
        const previewText = entry.text.length > 60 ? entry.text.substring(0, 60) + "..." : entry.text;
        const $entryHtml = $(`<div class="diary-entry clickable-entry"><div class="diary-date-block"><span class="diary-time">${entry.time}</span><span class="diary-date">${entry.date}</span></div><div class="diary-text">${previewText}</div></div>`);
        $entryHtml.on("click", () => openDiaryDetail(entry)); $feed.append($entryHtml);
    });
}

function openDiaryDetail(entry) {
    $("#snooper_diary_detail_date").text(`${entry.date} at ${entry.time}`); $("#snooper_diary_detail_text").text(entry.text);
    $("#snooper_diary_screen").hide(); $("#snooper_diary_detail_screen").fadeIn(150);
}

function handleKeypadClick(e) {
    if (inputPasscode.length >= 4) return;
    const num = $(e.currentTarget).data("num");
    if (num !== undefined) {
        inputPasscode += num; updatePasscodeUI();
        if (inputPasscode.length === 4) setTimeout(checkPasscode, 200);
    }
}
function updatePasscodeUI() { $(".passcode-dots .dot").removeClass("filled"); for (let i = 0; i < inputPasscode.length; i++) $(".passcode-dots .dot").eq(i).addClass("filled"); }
function checkPasscode() {
    if (inputPasscode === mockCorrectPasscode) {
        $("#snooper_lock_screen").addClass("unlock-anim");
        setTimeout(() => { $("#snooper_lock_screen").hide().removeClass("unlock-anim"); $("#snooper_home_screen").fadeIn(200); updateCharacterData(); }, 300);
    } else {
        $(".passcode-dots").addClass("shake"); toastr.error("Passcode Incorrect", "iPhone");
        setTimeout(() => { $(".passcode-dots").removeClass("shake"); inputPasscode = ""; updatePasscodeUI(); }, 500);
    }
}
function onPhoneButtonClick() {
    if (!extension_settings[extensionName].enabled) { toastr.warning("กรุณาเปิดใช้งานก่อนครับ", "Phone Snooper"); return; }
    inputPasscode = ""; updatePasscodeUI();
    $(".snooper-screen-view").hide(); $("#snooper_lock_screen").show();
    $("#snooper_phone_modal").fadeIn(250); updatePhoneClock(); updateCharacterData();
}
function onClosePhoneClick() { $("#snooper_phone_modal").fadeOut(250); }
function openApp(appId) { updateCharacterData(); $("#snooper_home_screen").hide(); $(`#${appId}`).fadeIn(150); }
function backToHome(currentAppId) { $(`#${currentAppId}`).hide(); $("#snooper_home_screen").fadeIn(150); }

jQuery(async () => {
    try {
        const settingsHtml = await $.get(`${extensionFolderPath}/example.html`);
        const $html = $(settingsHtml); 
        $("#extensions_settings2").append($html.filter(".char-phone-snooper-settings"));
        $("#snooper_phone_modal").remove(); $("body").append($html.filter("#snooper_phone_modal"));
       
        $("#phone_snooper_enabled").on("input", onCheckboxChange);
        $("#open_phone_btn").on("click", onPhoneButtonClick);
        $("#close_phone_btn").on("click", onClosePhoneClick);
        
        // 🚨 ผูกแอป Safari 🚨
        $("#app_icon_messages").on("click", () => openApp("snooper_chat_screen"));
        $("#app_icon_notes").on("click", () => openApp("snooper_diary_screen"));
        $("#app_icon_bank").on("click", () => openApp("snooper_bank_screen"));
        $("#app_icon_safari").on("click", () => openApp("snooper_safari_screen")); // 🚨
        
        $(".ios-home-indicator").on("click", function() {
            if ($("#snooper_lock_screen").is(":visible")) { onClosePhoneClick(); } 
            else { $(".snooper-screen-view").hide(); $("#snooper_home_screen").fadeIn(150); }
        });

        $("#back_from_chat").on("click", () => backToHome("snooper_chat_screen"));
        $("#back_from_diary").on("click", () => backToHome("snooper_diary_screen"));
        $("#back_from_bank").on("click", () => backToHome("snooper_bank_screen"));
        $("#back_from_safari").on("click", () => backToHome("snooper_safari_screen")); // 🚨
        
        $("#back_from_diary_detail").on("click", () => { $("#snooper_diary_detail_screen").hide(); $("#snooper_diary_screen").fadeIn(150); });
        $("#back_from_chat_room").on("click", () => { currentViewingNpc = null; $("#snooper_chat_room_screen").hide(); $("#snooper_chat_screen").fadeIn(150); });
        $(".keypad-btn").on("click", handleKeypadClick);
        
        eventSource.on(event_types.CHAT_CHANGED, onChatChanged);
        eventSource.on(event_types.MESSAGE_DELETED, onMessageDeleted);
        eventSource.on(event_types.MESSAGE_RECEIVED, onMessageReceived);
        
        setInterval(updatePhoneClock, 1000); loadSettings();
    } catch (error) { console.error(`[${extensionName}] ❌ Failed to load:`, error); }
});