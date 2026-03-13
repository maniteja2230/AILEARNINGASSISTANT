import os
import json
from flask import Flask, render_template, request, jsonify, send_file
from groq import Groq
from dotenv import load_dotenv
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, HRFlowable
from reportlab.lib.units import cm
from reportlab.lib import colors
import tempfile

load_dotenv()
app = Flask(__name__)
client = Groq(api_key=os.getenv("GROQ_API_KEY"))
MODEL = "llama-3.3-70b-versatile"

def ask_groq(prompt, system=None):
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})
    response = client.chat.completions.create(
        model=MODEL,
        messages=messages,
        max_tokens=1500
    )
    return response.choices[0].message.content

def parse_slides(raw):
    slides = []
    current = None
    for line in raw.split("\n"):
        line = line.strip()
        if line.startswith("SLIDE"):
            if current:
                slides.append(current)
            current = {"title": line, "points": [], "summary": ""}
        elif line.startswith("POINT:") and current:
            current["points"].append(line.replace("POINT:", "").strip())
        elif line.startswith("SUMMARY:") and current:
            current["summary"] = line.replace("SUMMARY:", "").strip()
    if current:
        slides.append(current)
    return slides

def parse_quiz(raw):
    questions = []
    current = None
    for line in raw.split("\n"):
        line = line.strip()
        if line.startswith("Q") and ":" in line and len(line) < 200:
            if current:
                questions.append(current)
            current = {"question": line, "options": [], "answer": "", "explanation": ""}
        elif line.startswith(("A)", "B)", "C)", "D)")) and current:
            current["options"].append(line)
        elif line.startswith("ANSWER:") and current:
            current["answer"] = line.replace("ANSWER:", "").strip()
        elif line.startswith("EXPLANATION:") and current:
            current["explanation"] = line.replace("EXPLANATION:", "").strip()
    if current:
        questions.append(current)
    return questions

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/generate", methods=["POST"])
def generate():
    data = request.json
    topic = data.get("topic")
    audience = data.get("audience")
    depth = data.get("depth")
    language = data.get("language", "English")
    subject = data.get("subject")

    system = f"""You are an expert educator and presentation designer.
    The learner is a {audience} studying {subject} at {depth} level.
    Respond in {language} language. Be clear, structured, detailed and engaging."""

    slides_prompt = f"""
    Create exactly 6 detailed educational slides about "{topic}" for a {audience} at {depth} level.

    Use this EXACT format:
    SLIDE [number]: [Title]
    POINT: [detailed point 1]
    POINT: [detailed point 2]
    POINT: [detailed point 3]
    POINT: [detailed point 4]
    SUMMARY: [one sentence key takeaway]

    Cover: Introduction, Core Concepts, How it Works, Real World Applications, Advantages & Challenges, Future & Summary.
    Respond in {language}.
    """
    slides_raw = ask_groq(slides_prompt, system)
    slides = parse_slides(slides_raw)

    quiz_prompt = f"""
    Create 5 multiple choice questions about "{topic}" for a {audience} at {depth} level.
    Use this EXACT format:

    Q1: [question]
    A) [option]
    B) [option]
    C) [option]
    D) [option]
    ANSWER: [letter]
    EXPLANATION: [why]

    Respond in {language}.
    """
    quiz_raw = ask_groq(quiz_prompt, system)
    quiz = parse_quiz(quiz_raw)

    return jsonify({
        "slides": slides,
        "slides_raw": slides_raw,
        "quiz": quiz,
        "topic": topic,
        "audience": audience,
        "depth": depth,
        "subject": subject,
        "language": language
    })

@app.route("/doubt", methods=["POST"])
def doubt():
    data = request.json
    question = data.get("question")
    topic = data.get("topic")
    context = data.get("context", "")
    audience = data.get("audience")
    depth = data.get("depth")
    subject = data.get("subject")
    language = data.get("language", "English")

    system = f"You are an expert tutor in {subject}. Respond in {language}."
    prompt = f"""
    The learner is studying "{topic}" as a {audience} at {depth} level.
    Context: {context}
    Question: {question}
    Answer clearly, thoroughly and in {language}.
    """
    answer = ask_groq(prompt, system)
    return jsonify({"answer": answer})

@app.route("/pdf", methods=["POST"])
def generate_pdf():
    data = request.json
    topic = data.get("topic")
    audience = data.get("audience")
    depth = data.get("depth")
    slides = data.get("slides", [])

    with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as f:
        path = f.name

    doc = SimpleDocTemplate(path, pagesize=A4,
        rightMargin=2*cm, leftMargin=2*cm,
        topMargin=2*cm, bottomMargin=2*cm)

    story = []

    # Cover
    cover_title = ParagraphStyle('CT', fontSize=28, fontName='Helvetica-Bold',
        textColor=colors.HexColor('#7c6af7'), spaceAfter=10, alignment=1)
    cover_sub = ParagraphStyle('CS', fontSize=13, fontName='Helvetica',
        textColor=colors.HexColor('#64748b'), spaceAfter=30, alignment=1)
    slide_title_s = ParagraphStyle('ST', fontSize=15, fontName='Helvetica-Bold',
        textColor=colors.HexColor('#5b4fd4'), spaceBefore=18, spaceAfter=8)
    point_s = ParagraphStyle('PS', fontSize=11, fontName='Helvetica',
        leftIndent=16, spaceAfter=5, textColor=colors.HexColor('#1e293b'))
    summary_s = ParagraphStyle('SS', fontSize=10, fontName='Helvetica-Oblique',
        textColor=colors.HexColor('#64748b'), leftIndent=16, spaceBefore=6)

    story.append(Spacer(1, 2*cm))
    story.append(Paragraph(f"AI Learning Assistant", cover_title))
    story.append(Paragraph(f"{topic}", cover_title))
    story.append(Spacer(1, 0.5*cm))
    story.append(Paragraph(f"Audience: {audience} | Level: {depth}", cover_sub))
    story.append(HRFlowable(width="100%", thickness=2, color=colors.HexColor('#7c6af7')))
    story.append(Spacer(1, 1*cm))

    for slide in slides:
        clean = lambda t: ''.join(c for c in t if ord(c) < 65536)
        story.append(Paragraph(clean(slide['title']), slide_title_s))
        story.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor('#e2e8f0')))
        for point in slide['points']:
            story.append(Paragraph(f"• {clean(point)}", point_s))
        if slide.get('summary'):
            story.append(Paragraph(f"Takeaway: {clean(slide['summary'])}", summary_s))
        story.append(Spacer(1, 0.4*cm))

    doc.build(story)
    return send_file(path, as_attachment=True,
        download_name=f"{topic.replace(' ', '_')}_lesson.pdf",
        mimetype='application/pdf')

if __name__ == "__main__":
    app.run(debug=True)
