const { onRequest } = require("firebase-functions/v2/https");
const { VertexAI } = require("@google-cloud/vertexai");
// 1. Initialize CORS properly to allow Flutter Web to connect
const cors = require('cors')({ origin: true });

// Initialize Vertex AI
const project = "sha-acredited-app";
const location = "us-central1";
const vertex_ai = new VertexAI({ project: project, location: location });

// Using gemini-1.5-flash for faster response times in a triage setting
const modelName = "gemini-1.5-flash";

exports.triagePatient = onRequest({
    timeoutSeconds: 60, // Give the AI enough time to read the large PDF
    memory: "256MiB",
    cors: true // Enable Firebase's built-in CORS support as a backup
}, async (req, res) => {
   
    // 2. Wrap the entire logic in the CORS handler
    return cors(req, res, async () => {
       
        // Only allow POST requests from your Flutter app
        if (req.method !== "POST") {
            return res.status(405).send({ error: "Method Not Allowed" });
        }

        const { symptoms, city } = req.body;

        if (!symptoms || !city) {
            return res.status(400).send({ error: "Missing symptoms or city in request." });
        }

        try {
            const generativeModel = vertex_ai.getGenerativeModel({ model: modelName });

            const request = {
                contents: [
                    {
                        role: "user",
                        parts: [
                            {
                                // 3. Ensure this path matches your Firebase Storage exactly
                                fileData: {
                                    mimeType: "application/pdf",
                                    fileUri: "gs://sha-acredited-app.firebasestorage.app/LIST_OF_LICENSED_HEALTH_CARE_FACILITIES_BY_KMPDC.pdf"
                                }
                            },
                            {
                                text: `You are the official AI assistant for the SHA Accredited App.
                                       A patient in ${city} County reports: "${symptoms}".
                                       
                                       INSTRUCTIONS:
                                       1. Analyze the symptoms and determine the urgency (Emergency vs Non-Emergency).
                                       2. Identify the required Facility Level (Level 2 to Level 6).
                                       3. Cross-reference the attached PDF to find 2-3 specific ACCREDITED hospitals in ${city} that match this level.
                                       
                                       RESPONSE FORMAT:
                                       - Start with a brief assessment.
                                       - List the recommended hospitals clearly.
                                       - Include a disclaimer that this is AI-assisted triage and they should seek immediate care for emergencies.`
                            }
                        ]
                    }
                ]
            };

            const result = await generativeModel.generateContent(request);
            const response = await result.response;
            const aiText = response.candidates[0].content.parts[0].text;

            // 4. Send the recommendation back to your Flutter App
            res.status(200).send({ recommendation: aiText });

        } catch (error) {
            console.error("AI processing error:", error);
            res.status(500).send({
                error: "Failed to analyze symptoms.",
                details: error.message
            });
        }
    });
});
