import api from "../../backend/voice-api.js";

export default api.voiceHandler("transcribe", { requireToken: true });
