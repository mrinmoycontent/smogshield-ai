# 🌫️ SmogShield AI
### Your Intelligent Winter Smog & Air Quality Companion

**SmogShield AI** is a Generative AI-powered air-quality assistant designed to help families and communities navigate severe winter smog and urban air pollution through real-time air-quality monitoring, personalized safety recommendations, sustainable daily routines, and environmental impact tracking.

🔗 **Live Application:** https://smogshield-ai.ai.studio/

---

## 🎯 Problem Statement

Severe winter smog and urban air pollution pose significant challenges to public health and everyday life. Families often lack accessible, personalized guidance on when to go outdoors, how to improve indoor air quality, and how to adopt sustainable habits.

SmogShield AI addresses this challenge by combining real-world air-quality data with AI-powered recommendations to turn pollution information into practical daily decisions.

## 🌍 Chosen Challenge Vertical

**Winter Smog & Urban Air Pollution – Family and Community Air Quality Assistance**

Target users:
- Families with children and elderly members.
- Urban commuters.
- Environmentally conscious households.
- Communities seeking practical pollution-reduction guidance.

## ✨ Key Features

### 1. Real-Time Air Quality Dashboard
- Location-based air-quality monitoring.
- Live US AQI and European AQI readings.
- PM2.5, PM10, ozone, nitrogen dioxide, sulphur dioxide and carbon monoxide information when available.
- Pollution severity indicators.
- Data source and timestamp visibility.

### 2. GenAI Family Safety Assistant
- Gemini-powered conversational assistant.
- Context-aware household recommendations.
- Practical outdoor activity and commuting guidance.
- Indoor air-quality suggestions.
- Recommendations based on actual air-quality readings and available household preferences.

### 3. Interactive Air Quality Trend Analytics
- 6-hour, 12-hour, 24-hour, 48-hour and 7-day time-range controls.
- Interactive AQI trend charts.
- PM2.5 and PM10 comparisons.
- Pollutant trend analysis.
- Interactive tooltips and selected-hour readings.
- Historical, observed and forecast data classification where available.

### 4. Low-Emission Routine Planner
- Public transport and carpooling alternatives.
- Walking and cycling recommendations.
- Reduced unnecessary vehicle trips.
- Sustainable household practices.
- Practical daily action suggestions.

### 5. Indoor Air Quality Optimizer
- Ventilation timing guidance.
- HEPA air purifier recommendations.
- Cooking-emission reduction.
- Indoor dust management.
- Practical clean-air room suggestions.

### 6. Environmental Impact Tracker
- Sustainable action logging.
- Estimated CO₂e emissions avoided.
- Daily and weekly environmental progress.
- Transparent emission-factor assumptions.
- Downloadable environmental impact report in PDF format.

### 7. Smart Alerts & Daily Actions
- Pollution-aware daily guidance.
- Morning, afternoon and evening recommendations.
- Practical safety actions based on available telemetry.

---

## 🧠 AI Integration and Decision-Making

SmogShield AI uses Google Gemini to power its Family Safety Assistant.

The application combines:
1. Actual air-quality telemetry from Open-Meteo.
2. User-provided household preferences.
3. Contextual AI reasoning.
4. Practical and explainable recommendations.

**Important design principle:** The dashboard, daily brief, smart alerts and routine planner operate independently of Gemini. Gemini is reserved for explicit user questions in the Family Safety Assistant.

This reduces unnecessary API calls and allows essential dashboard functionality to continue even when AI services are unavailable.

## 🔧 Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript |
| Styling | Tailwind CSS |
| Generative AI | Google Gemini API |
| Air Quality Data | Open-Meteo Air Quality API |
| Data Visualization | Recharts |
| PDF Generation | jsPDF, jsPDF-AutoTable |
| Icons | Lucide |
| Development Platform | Google AI Studio |
| Version Control | Git and GitHub |

## 🔄 How It Works

1. The user selects a location or enables location-based access.
2. The application retrieves available air-quality information from Open-Meteo.
3. The dashboard displays AQI and pollutant readings.
4. Trend analytics processes available hourly records and calculates relevant summaries.
5. The user can submit a household air-quality question to the Gemini-powered assistant.
6. The application generates practical recommendations based on available readings and user preferences.
7. Users record sustainable actions and view estimated environmental savings.
8. The application generates a downloadable PDF impact report.

## 📊 Environmental Impact Calculation

SmogShield AI estimates avoided CO₂-equivalent emissions using user-recorded sustainable actions and configurable emission factors.

Example:

**Estimated CO₂e avoided = Activity input × Applicable emission factor**

These figures are estimates, not independently verified carbon measurements.

Individual household actions are not presented as directly reducing measured local AQI.

## 🔐 Security, Privacy & Responsible AI

- Gemini API keys are maintained using server-side secrets.
- API credentials must never be committed to the public repository.
- Household information is not fabricated when missing.
- Missing pollutant readings are not converted to zero.
- Observed and forecast readings are distinguished.
- AI recommendations are informational environmental guidance, not medical diagnosis.
- Location and household data should be collected only when needed.

## 🚀 Getting Started

### Prerequisites

- Node.js and npm.
- Google AI Studio Gemini API key.
- Git.

### Installation

Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/smogshield-ai.git
```

Navigate into the project:

```bash
cd smogshield-ai
```

Install dependencies:

```bash
npm install
```

Configure the Gemini API key using the server-side environment configuration expected by the project:

```env
GEMINI_API_KEY=your_gemini_api_key
```

Do not commit your actual `.env` file or API key.

Start the development server:

```bash
npm run dev
```

Build for production:

```bash
npm run build
```

## 🧪 Testing & Validation

The project has been tested for:

- TypeScript compilation.
- Production Vite build.
- Open-Meteo data integration.
- Bengaluru air-quality dashboard.
- Interactive trend analytics.
- Daily brief API functionality without Gemini calls.
- Gemini-powered Family Safety Assistant.
- Environmental impact calculations.
- PDF report generation.

## ⚠️ Assumptions & Limitations

- Air-quality information depends on Open-Meteo data availability and model coverage.
- API readings are not necessarily direct ground-monitor measurements.
- Forecast values are not equivalent to observed measurements.
- Environmental impact values depend on user inputs and configurable emission factors.
- Recommendations are general environmental health guidance, not clinical advice.
- Gemini-powered functionality depends on API availability and applicable usage quotas.

## 🌱 Project Vision

SmogShield AI aims to make air-quality information more accessible, understandable and actionable.

By combining real-world pollution data, Generative AI and sustainable lifestyle recommendations, the project encourages individuals and communities to make informed decisions for healthier indoor environments and a more sustainable urban future.

---

**Created for Prompt Wars | Challenge Vertical: Winter Smog & Urban Air Pollution.**

🌍 *Breathe Smarter. Live Greener. Stay Informed.*
