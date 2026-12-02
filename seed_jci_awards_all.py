import json
from sqlalchemy import text
from app.core.database import engine, Base
from app.models.models import ProjectReportTemplate, ProjectReportSubmission

COMMON_OPENING_FIELDS = [
    {
        "key": "national_organization",
        "label": "National Organization",
        "type": "text",
        "default_value": "JCI Indonesia",
        "placeholder": "JCI Indonesia",
        "required": True
    },
    {
        "key": "nominator_email",
        "label": "Email Member (Nominator)",
        "type": "email",
        "max_length": 50,
        "placeholder": "email.member@jci.cc (maks. 50 karakter)",
        "required": True
    },
    {
        "key": "purpose",
        "label": "Purpose",
        "type": "textarea",
        "max_length": 200,
        "placeholder": "Tujuan utama nominasi / proyek (maks. 200 karakter)...",
        "required": True
    },
    {
        "key": "start_date",
        "label": "Start Date",
        "type": "date",
        "required": True
    },
    {
        "key": "end_date",
        "label": "End Date",
        "type": "date",
        "required": True
    },
    {
        "key": "overview",
        "label": "Overview (Brief Description)",
        "type": "textarea",
        "max_length": 200,
        "placeholder": "Ringkasan singkat entri (maks. 200 karakter)...",
        "required": True
    },
    {
        "key": "best_photos",
        "label": "Best Photo (2-3 foto, maks. 1 MB per file)",
        "type": "file_multi",
        "min_files": 2,
        "max_files": 3,
        "max_size_mb": 1,
        "placeholder": "Unggah 2 sampai 3 foto terbaik (JPG/PNG, masing-masing maks. 1 MB)",
        "required": True
    },
    {
        "key": "video_showcasing_url",
        "label": "Video Showcasing (45 seconds - Link Google Drive / YouTube)",
        "type": "url",
        "placeholder": "https://drive.google.com/... atau https://youtu.be/... (durasi maks. 45 detik)",
        "required": False
    }
]

AWARD_CATEGORIES_ALL = [
    {
        "code": "PROG_01_RISE",
        "name": "Program 01. Best JCI RISE Project",
        "objective": "To promote projects run by JCI Local Organizations that contribute to and promote the expansion of the JCI RISE initiative (Rebuild, Invest, Sustain and Evolve) to make economies and workforces more resilient for the future.",
        "sections": [
            {
                "title": "Program Objectives and Strategic Execution",
                "weight": 20,
                "questions": [
                    {"key": "rise_obj_1", "question": "What were the objectives of this program?", "expected": "Clearly state the primary objectives, detailing how they aim to enhance economic resilience."},
                    {"key": "rise_obj_2", "question": "How does this program align to the JCI RISE initiative?", "expected": "Explain how the project integrates with the pillars of the JCI RISE initiative."},
                    {"key": "rise_obj_3", "question": "What pillar of JCI RISE did this project address?", "expected": "Identify and describe the specific pillar(s) targeted by the project (Rebuild, Invest, Sustain, Evolve)."},
                    {"key": "rise_obj_4", "question": "How does this project advance the mission of JCI RISE to make economies and workforces more resilient for the future?", "expected": "Discuss the strategic impacts of the project on economic resilience and workforce development."},
                    {"key": "rise_obj_5", "question": "Explain how this project is NOT a charity or a humanitarian project.", "expected": "Differentiate the project's sustainable economic development focus from charitable or humanitarian efforts."}
                ]
            },
            {
                "title": "Planning, Execution, and Financial Oversight",
                "weight": 20,
                "questions": [
                    {"key": "rise_fin_1", "question": "Describe the economic impact of this project.", "expected": "Detail the economic benefits realized by the project, including metrics and outcomes."},
                    {"key": "rise_fin_2", "question": "Which economic sector was targeted?", "expected": "Identify the economic sector impacted and explain why it was chosen."},
                    {"key": "rise_fin_3", "question": "How will the surplus be used to grow your local organization?", "expected": "Outline how any financial surplus will be reinvested to further economic resilience and organizational growth."}
                ]
            },
            {
                "title": "Member Engagement and Value Creation",
                "weight": 20,
                "questions": [
                    {"key": "rise_mem_1", "question": "How did this program seek to exhibit JCI Values, especially \"free enterprise\"?", "expected": "Explain how the project reflected and promoted the value of free enterprise."},
                    {"key": "rise_mem_2", "question": "How was free enterprise promoted during the project?", "expected": "Describe specific activities and strategies used to advance free enterprise through the project."}
                ]
            },
            {
                "title": "Brand Enhancement and Strategic Alignment",
                "weight": 15,
                "questions": [
                    {"key": "rise_brd_1", "question": "How did this project increase awareness of JCI with future members?", "expected": "Discuss recruitment strategies and their effectiveness in attracting new members."},
                    {"key": "rise_brd_2", "question": "How did this project increase awareness of JCI with corporate sponsors or government officials?", "expected": "Detail collaborations with businesses and government entities and how these have benefited the JCI brand."},
                    {"key": "rise_brd_3", "question": "Describe how your project helped raise awareness about the JCI brand.", "expected": "Evaluate the overall impact of the project on enhancing the visibility and credibility of the JCI brand."},
                    {"key": "rise_brd_4", "question": "How did this program align with the JCI Plan of Action and the new global direction of JCI on enterprising leadership?", "expected": "Discuss how the project aligns with and supports JCI's strategic goals and objectives."}
                ]
            },
            {
                "title": "Membership Growth and Organizational Benefit",
                "weight": 10,
                "questions": [
                    {"key": "rise_grw_1", "question": "What was the final increase in members thanks to this project (number and %)?", "expected": "Provide specific data on how the project contributed to membership growth."},
                    {"key": "rise_grw_2", "question": "How did the Local Organization benefit from running this project?", "expected": "Discuss broader organizational benefits such as enhanced community relations, improved internal structures, and increased operational capabilities."},
                    {"key": "rise_grw_3", "question": "Describe how your project targeted membership growth.", "expected": "Explain the strategies used specifically to attract new members through the project."}
                ]
            },
            {
                "title": "Sustained Impact and Future Enhancement",
                "weight": 5,
                "questions": [
                    {"key": "rise_sus_1", "question": "What strategies were employed to promote this program?", "expected": "Outline the promotional strategies used and their effectiveness in raising program visibility."},
                    {"key": "rise_sus_2", "question": "How effective was the promotional campaign? Please provide relevant figures.", "expected": "Evaluate the success of the promotional activities, supported by statistics and feedback."},
                    {"key": "rise_sus_3", "question": "Who were the partners involved in this program, and if none, please indicate N/A?", "expected": "List any partnering organizations and describe their roles."},
                    {"key": "rise_sus_4", "question": "Describe the roles and contributions of the partners in the program.", "expected": "Detail the contributions of each partner and how they enhanced the project's success."}
                ]
            }
        ]
    },
    {
        "code": "PROG_02_ENTREPRENEURSHIP",
        "name": "Program 02. Best Local Entrepreneurship and Business Program",
        "objective": "To promote programs run by JCI Local Organizations that promote developing leadership skills through diverse and innovative business and entrepreneurial efforts to create the mindset of a Global Entrepreneur and seek to build future JCI-inspired unicorn businesses.",
        "sections": [
            {
                "title": "Program Objectives and Strategic Execution",
                "weight": 25,
                "questions": [
                    {"key": "ent_obj_1", "question": "What were the primary objectives of the program?", "expected": "Clearly state the primary objectives, detailing how they aim to develop entrepreneurial skills and business acumen in line with JCI's mission."},
                    {"key": "ent_obj_2", "question": "Describe the key strategies and methods used in the execution of the program.", "expected": "Explain the strategic approaches and methodologies employed, focusing on how these methods facilitate entrepreneurial development."},
                    {"key": "ent_obj_3", "question": "In what ways did the program cultivate enterprising young leaders for a changing world?", "expected": "Detail how the project promoted leadership skills relevant to global entrepreneurship."},
                    {"key": "ent_obj_4", "question": "How did this initiative align with the JCI Plan of Action and the strategic direction towards enterprising leadership?", "expected": "Discuss how the program integrates with JCI's broader strategic goals and promotes the organization's vision for entrepreneurship."}
                ]
            },
            {
                "title": "Planning, Execution, and Financial Oversight",
                "weight": 20,
                "questions": [
                    {"key": "ent_fin_1", "question": "What were the specific economic goals and expected outcomes of the project?", "expected": "Detail the economic objectives of the project, including growth targets and sustainability initiatives."},
                    {"key": "ent_fin_2", "question": "How was the economic impact on the local economy measured?", "expected": "Describe the metrics and methods used to assess the economic impact of the project on the local community."},
                    {"key": "ent_fin_3", "question": "What was the financial outcome of the project—surplus or deficit?", "expected": "Report the financial results of the project, providing specific figures and context."},
                    {"key": "ent_fin_4", "question": "If a surplus occurred, how is it planned to be reinvested in the local organization?", "expected": "Outline how any financial surplus will be reinvested to sustain and expand the program."}
                ]
            },
            {
                "title": "Member Engagement and Value Creation",
                "weight": 20,
                "questions": [
                    {"key": "ent_mem_1", "question": "How did the program reflect JCI's commitment to free enterprise?", "expected": "Explain how the project advanced JCI's values of free enterprise through its activities and outcomes."},
                    {"key": "ent_mem_2", "question": "Describe the methods used to advance the concept of free enterprise throughout the project.", "expected": "Detail specific actions taken to promote free enterprise principles among participants and the broader community."}
                ]
            },
            {
                "title": "Brand Enhancement and Strategic Alignment",
                "weight": 15,
                "questions": [
                    {"key": "ent_brd_1", "question": "How did the project boost the local visibility and credibility of the JCI brand?", "expected": "Discuss strategies used to enhance the JCI brand through the project, including media outreach and public engagements."},
                    {"key": "ent_brd_2", "question": "How did the project attract and increase awareness among potential future members?", "expected": "Describe recruitment strategies and their effectiveness in attracting new members."},
                    {"key": "ent_brd_3", "question": "In what ways did this project elevate JCI's visibility among corporate sponsors and government officials?", "expected": "Detail collaborations with businesses and government entities and how these have benefited the JCI brand."},
                    {"key": "ent_brd_4", "question": "How was this program aligned with the JCI Plan of Action and JCI's renewed focus on enterprising leadership?", "expected": "Discuss how the project aligns with and supports JCI's strategic goals and objectives."}
                ]
            },
            {
                "title": "Membership Growth and Organizational Benefit",
                "weight": 10,
                "questions": [
                    {"key": "ent_grw_1", "question": "What was the increase in members (number and percentage) attributed to this project?", "expected": "Provide specific data on how the project contributed to membership growth."},
                    {"key": "ent_grw_2", "question": "How did the Local Organization benefit from implementing this project?", "expected": "Discuss broader organizational benefits such as enhanced community relations, improved internal structures, and increased operational capabilities."}
                ]
            },
            {
                "title": "Sustained Impact and Future Enhancement",
                "weight": 10,
                "questions": [
                    {"key": "ent_sus_1", "question": "What strategies were employed to promote this program?", "expected": "Outline the promotional strategies used and their effectiveness in raising program visibility."},
                    {"key": "ent_sus_2", "question": "How effective was the promotional campaign? Please provide relevant figures.", "expected": "Evaluate the success of the promotional activities, supported by statistics and feedback."},
                    {"key": "ent_sus_3", "question": "Who were the partners involved in this program, and if none, please indicate N/A?", "expected": "List any partnering organizations and describe their roles."},
                    {"key": "ent_sus_4", "question": "Describe the roles and contributions of the partners in the program.", "expected": "Detail the contributions of each partner and how they enhanced the project's success."}
                ]
            }
        ]
    },
    {
        "code": "PROG_03_INDIVIDUAL_DEV",
        "name": "Program 03. Best Local Individual Development Program",
        "objective": "To promote programs run by JCI Local Organizations that promote developing leadership skills and encouraging the continued efforts to build diverse skill sets and develop enterprising young leaders who are at the same time Global Entrepreneurs, Communicators, Networkers and Change-Makers.",
        "sections": [
            {
                "title": "Program Objectives and Strategic Execution",
                "weight": 25,
                "questions": [
                    {"key": "ind_obj_1", "question": "What were the primary objectives of the program?", "expected": "Clearly state the primary objectives, detailing how they support personal and professional development in line with JCI's mission."},
                    {"key": "ind_obj_2", "question": "Describe the key strategies and methods used in the execution of the program.", "expected": "Explain the strategic approaches and methodologies employed, focusing on how these methods facilitate skill development and leadership growth."},
                    {"key": "ind_obj_3", "question": "In what ways did the program cultivate enterprising young leaders for a changing world?", "expected": "Detail how the project promoted leadership skills relevant to global entrepreneurship and change-making."},
                    {"key": "ind_obj_4", "question": "How did this initiative align with the JCI Plan of Action and the strategic direction towards enterprising leadership?", "expected": "Discuss how the program integrates with JCI's broader strategic goals and promotes the organization's vision."}
                ]
            },
            {
                "title": "Planning, Execution, and Financial Oversight",
                "weight": 20,
                "questions": [
                    {"key": "ind_fin_1", "question": "Describe the execution process. How were the project's activities coordinated to align with the financial goals?", "expected": "Provide insights into the planning and execution phases, showing how activities were strategically aligned with financial and development objectives."},
                    {"key": "ind_fin_2", "question": "How effectively were the budget and financial resources managed to achieve the desired outcomes?", "expected": "Evaluate the effectiveness of financial management, focusing on budget adherence and resource utilization."},
                    {"key": "ind_fin_3", "question": "What was the financial outcome of the project, whether surplus or deficit? How will any financial surplus be reinvested to develop your local organization?", "expected": "Detail the financial results and plans for reinvestment to ensure the sustainability and growth of the organization."}
                ]
            },
            {
                "title": "Member Engagement and Value Creation",
                "weight": 20,
                "questions": [
                    {"key": "ind_mem_1", "question": "What was the total member involvement, and what roles did they play?", "expected": "Describe the extent of member participation and their roles, emphasizing how the project facilitated personal and professional development."},
                    {"key": "ind_mem_2", "question": "In what ways did this program enhance the experience and benefits for your members?", "expected": "Explain the benefits realized by members through their involvement, including advanced training opportunities and networking."}
                ]
            },
            {
                "title": "Brand Enhancement and Strategic Alignment",
                "weight": 15,
                "questions": [
                    {"key": "ind_brd_1", "question": "How did the project boost the local visibility and credibility of the JCI brand?", "expected": "Discuss the strategies used to enhance local brand visibility and credibility, including outreach efforts and media engagement."},
                    {"key": "ind_brd_2", "question": "In what ways did this project elevate JCI's visibility among corporate sponsors and government officials?", "expected": "Detail interactions with corporations and government entities, illustrating how these relationships benefited the JCI brand."},
                    {"key": "ind_brd_3", "question": "How did the project attract and increase awareness among potential future members?", "expected": "Describe the outreach and recruitment strategies that successfully attracted new members and raised organizational awareness."}
                ]
            },
            {
                "title": "Membership Growth and Organizational Benefit",
                "weight": 10,
                "questions": [
                    {"key": "ind_grw_1", "question": "What was the increase in members (number and percentage) attributed to this project?", "expected": "Provide specific figures on membership increases, supported by data and testimonials."},
                    {"key": "ind_grw_2", "question": "How did the Local Organization benefit from implementing this project?", "expected": "Discuss the broader organizational benefits, such as strengthened community relations, improved internal structures, and enhanced reputation."}
                ]
            },
            {
                "title": "Sustained Impact and Future Enhancement",
                "weight": 10,
                "questions": [
                    {"key": "ind_sus_1", "question": "What long-term effects are anticipated from this project?", "expected": "Outline the expected enduring benefits of the project, emphasizing sustainability and ongoing impact."},
                    {"key": "ind_sus_2", "question": "What modifications would you propose to enhance the project's outcomes?", "expected": "Reflect on potential improvements, suggesting actionable changes to enhance the effectiveness and impact of future iterations."}
                ]
            }
        ]
    },
    {
        "code": "PROG_04_GROWTH_DEV",
        "name": "Program 04. Best Local Growth & Development Program",
        "objective": "To promote programs run by JCI Local Organizations and members that aim to grow JCI membership in a sustainable number by creating strong value proposals that help recruit talented new members and value existing ones, in order to enhance the JCI brand at local and national level.",
        "sections": [
            {
                "title": "Program Objectives and Economic Impact",
                "weight": 25,
                "questions": [
                    {"key": "grd_obj_1", "question": "What were the primary objectives of the program?", "expected": "Clearly state the primary objectives, explaining how these objectives support JCI's mission and address local needs for membership growth."},
                    {"key": "grd_obj_2", "question": "Describe the key strategies and methods used in the execution of the program.", "expected": "Detail the strategic approaches and methodologies employed to achieve the program's objectives, including any innovative tactics."},
                    {"key": "grd_obj_3", "question": "In what ways did the program cultivate enterprising young leaders for a changing world?", "expected": "Explain how the program fostered leadership skills among members, particularly in adapting to and leading change."},
                    {"key": "grd_obj_4", "question": "How did this initiative align with the JCI Plan of Action and the strategic direction towards enterprising leadership?", "expected": "Discuss how the program fits into JCI's broader strategic goals and enhances the organization's focus on leadership."}
                ]
            },
            {
                "title": "Planning, Execution, and Financial Oversight",
                "weight": 20,
                "questions": [
                    {"key": "grd_fin_1", "question": "Describe the execution process. How were the project's activities coordinated to align with the financial goals?", "expected": "Provide insights into the planning and execution phases, showing how activities were strategically aligned with financial objectives."},
                    {"key": "grd_fin_2", "question": "How effectively were the budget and financial resources managed to achieve the desired outcomes?", "expected": "Evaluate the effectiveness of financial management, focusing on budget adherence and resource utilization."},
                    {"key": "grd_fin_3", "question": "What was the financial outcome of the project, whether surplus or deficit? How will any financial surplus be reinvested to develop your local organization?", "expected": "Detail the financial results and plans for reinvestment to ensure the sustainability and growth of the organization."}
                ]
            },
            {
                "title": "Member Engagement and Value Creation",
                "weight": 20,
                "questions": [
                    {"key": "grd_mem_1", "question": "What was the total member involvement, and what roles did they play?", "expected": "Describe the extent of member participation and their roles, emphasizing how the project facilitated member development and engagement."},
                    {"key": "grd_mem_2", "question": "In what ways did this program enhance the experience and benefits for your members?", "expected": "Explain the benefits realized by members through their involvement, including personal and professional growth opportunities."}
                ]
            },
            {
                "title": "Brand Enhancement and Strategic Alignment",
                "weight": 15,
                "questions": [
                    {"key": "grd_brd_1", "question": "How did the project boost the local visibility and credibility of the JCI brand?", "expected": "Discuss the strategies used to enhance local brand visibility and credibility, including outreach efforts and media engagement."},
                    {"key": "grd_brd_2", "question": "In what ways did this project elevate JCI's visibility among corporate sponsors and government officials?", "expected": "Detail interactions with corporations and government entities, illustrating how these relationships benefited the JCI brand."},
                    {"key": "grd_brd_3", "question": "How did the project attract and increase awareness among potential future members?", "expected": "Describe the outreach and recruitment strategies that successfully attracted new members and raised organizational awareness."}
                ]
            },
            {
                "title": "Membership Growth and Organizational Benefits",
                "weight": 10,
                "questions": [
                    {"key": "grd_grw_1", "question": "What was the increase in members (number and percentage) attributed to this project?", "expected": "Provide specific figures on membership increases, supported by data and testimonials."},
                    {"key": "grd_grw_2", "question": "How did the Local Organization benefit from implementing this project?", "expected": "Discuss the broader organizational benefits, such as strengthened community relations, improved internal structures, and enhanced reputation."}
                ]
            },
            {
                "title": "Sustained Impact and Future Enhancements",
                "weight": 10,
                "questions": [
                    {"key": "grd_sus_1", "question": "What long-term effects are anticipated from this project?", "expected": "Outline the expected enduring benefits of the project, emphasizing sustainability and ongoing impact."},
                    {"key": "grd_sus_2", "question": "What modifications would you propose to enhance the project's outcomes?", "expected": "Reflect on potential improvements, suggesting actionable changes to enhance the effectiveness and impact of future iterations."}
                ]
            }
        ]
    },
    {
        "code": "PROG_05_INTL_COOP",
        "name": "Program 05. Best International Cooperation Project",
        "objective": "To promote programs run by JCI Local Organizations that collaborate with other JCI chapters internationally to develop strong relationships and partnerships that encourage organizations to partner across borders in the mindset of Global Networkers.",
        "sections": [
            {
                "title": "Program Objectives and Strategic Execution",
                "weight": 20,
                "questions": [
                    {"key": "int_obj_1", "question": "What were the primary goals of this program?", "expected": "Clearly state the primary goals, explaining how they align with JCI's mission of international cooperation."},
                    {"key": "int_obj_2", "question": "Who were the international partners in this project, and what roles did they play?", "expected": "Describe the partners involved, their roles, and how their participation enhanced the project's outcomes."},
                    {"key": "int_obj_3", "question": "How did this project capitalize on international opportunities?", "expected": "Explain how the project leveraged international collaboration to achieve its goals and deliver benefits."}
                ]
            },
            {
                "title": "Planning, Execution, and Financial Oversight",
                "weight": 15,
                "questions": [
                    {"key": "int_fin_1", "question": "Describe the execution process. How were the project's activities coordinated to align with the financial goals?", "expected": "Detail the planning and execution, highlighting how activities aligned with financial objectives."},
                    {"key": "int_fin_2", "question": "How effectively were the budget and financial resources managed to achieve the desired outcomes?", "expected": "Assess the effectiveness of budget management and resource allocation."},
                    {"key": "int_fin_3", "question": "What was the financial outcome of the project, whether surplus or deficit? How will any financial surplus be reinvested to develop your local organization?", "expected": "Report on the financial results and describe plans for any surplus."}
                ]
            },
            {
                "title": "Member Engagement and Value Creation",
                "weight": 20,
                "questions": [
                    {"key": "int_mem_1", "question": "How did this program seek to exhibit JCI Values, especially \"free enterprise\"?", "expected": "Explain how the project reflected and promoted the value of free enterprise."},
                    {"key": "int_mem_2", "question": "How was free enterprise promoted during the project?", "expected": "Describe specific activities and strategies used to advance free enterprise through the project."}
                ]
            },
            {
                "title": "Brand Enhancement and Strategic Alignment",
                "weight": 20,
                "questions": [
                    {"key": "int_brd_1", "question": "How did the project boost the local visibility and credibility of the JCI brand?", "expected": "Evaluate the impact on JCI's local brand visibility due to the project."},
                    {"key": "int_brd_2", "question": "How did the project attract and increase awareness among potential future members?", "expected": "Describe the effectiveness of the project in recruiting new members."},
                    {"key": "int_brd_3", "question": "In what ways did this project elevate JCI's visibility among corporate sponsors and government officials?", "expected": "Detail interactions with businesses and government entities, showcasing benefits to JCI's brand."},
                    {"key": "int_brd_4", "question": "How was this program aligned with the JCI Plan of Action and JCI's renewed focus on enterprising leadership?", "expected": "Discuss how the project aligns with and supports JCI's strategic goals."}
                ]
            },
            {
                "title": "Membership Growth and Organizational Benefit",
                "weight": 15,
                "questions": [
                    {"key": "int_grw_1", "question": "What was the increase in members (number and percentage) attributed to this project?", "expected": "Provide specific figures on membership increases, supported by data and testimonials."},
                    {"key": "int_grw_2", "question": "How did the Local Organization benefit from implementing this project?", "expected": "Discuss broader organizational benefits, such as strengthened international relations and improved operational capabilities."},
                    {"key": "int_grw_3", "question": "Explain how this project was specifically designed to boost membership growth.", "expected": "Elaborate on strategies used to leverage the project for membership expansion."}
                ]
            },
            {
                "title": "Sustained Impact and Future Enhancement",
                "weight": 10,
                "questions": [
                    {"key": "int_sus_1", "question": "What long-term effects are anticipated from this project?", "expected": "Outline the expected enduring benefits and sustainability of the project's impacts."},
                    {"key": "int_sus_2", "question": "What modifications would you propose to enhance the project's outcomes?", "expected": "Suggest actionable changes to improve future project implementations based on lessons learned."}
                ]
            }
        ]
    },
    {
        "code": "PROG_06_INTER_ORG",
        "name": "Program 06. Best Inter-Organization Collaboration Project",
        "objective": "To promote collaboration between JCI Local Organizations and outside of JCI to increase their impact by working with win-win external partnerships, especially BNI, AIESEC, WBAF, ICC and the United Nation that yield brand awareness, membership growth/retention and financial sustainability.",
        "sections": [
            {
                "title": "Program Objectives and Strategic Execution",
                "weight": 20,
                "questions": [
                    {"key": "ior_obj_1", "question": "What were the primary objectives of the program?", "expected": "Clearly articulate the primary goals of the collaboration and how they align with JCI's mission."},
                    {"key": "ior_obj_2", "question": "In what ways did the program cultivate enterprising young leaders for a changing world?", "expected": "Describe how the program developed leadership qualities among participants, emphasizing skills relevant to global entrepreneurship and innovation."},
                    {"key": "ior_obj_3", "question": "How did this initiative align with the JCI Plan of Action and the strategic direction towards enterprising leadership?", "expected": "Discuss the congruence between the project's objectives and JCI's strategic goals, highlighting specific elements of the Plan of Action."}
                ]
            },
            {
                "title": "Planning, Execution, and Financial Oversight",
                "weight": 20,
                "questions": [
                    {"key": "ior_fin_1", "question": "Describe the execution process. How were the project's activities coordinated to align with the financial goals?", "expected": "Detail the planning and execution, focusing on financial alignment and project management effectiveness."},
                    {"key": "ior_fin_2", "question": "How effectively were the budget and financial resources managed to achieve the desired outcomes?", "expected": "Evaluate the management of resources, providing insights into budgeting, spending, and resource utilization."},
                    {"key": "ior_fin_3", "question": "What was the financial outcome of the project, whether surplus or deficit? How will any financial surplus be reinvested to develop your local organization?", "expected": "Report on the financial results and detail plans for any surplus, highlighting sustainability and future project funding."}
                ]
            },
            {
                "title": "Member Engagement and Value Creation",
                "weight": 20,
                "questions": [
                    {"key": "ior_mem_1", "question": "What was the total member involvement, and what roles did they play?", "expected": "Describe the scope of member involvement, detailing roles and the extent of engagement throughout the project."},
                    {"key": "ior_mem_2", "question": "In what ways did this program enhance the experience and benefits for your members?", "expected": "Explain how the collaboration improved members' experiences, focusing on skill development, networking opportunities, and personal growth."}
                ]
            },
            {
                "title": "Brand Enhancement and Strategic Alignment",
                "weight": 15,
                "questions": [
                    {"key": "ior_brd_1", "question": "How did the project boost the local visibility and credibility of the JCI brand?", "expected": "Assess the impact on JCI's local brand visibility, including public relations gains and media exposure."},
                    {"key": "ior_brd_2", "question": "How did the project attract and increase awareness among potential future members?", "expected": "Detail the strategies that led to increased interest and engagement from potential members."}
                ]
            },
            {
                "title": "Membership Growth and Organizational Benefit",
                "weight": 15,
                "questions": [
                    {"key": "ior_grw_1", "question": "What was the increase in members (number and percentage) attributed to this project?", "expected": "Provide specific figures and analysis on how the project contributed to membership growth."},
                    {"key": "ior_grw_2", "question": "How did the Local Organization benefit from implementing this project?", "expected": "Discuss the broader impacts on the organization, including strengthened capabilities, enhanced reputation, and other strategic benefits."},
                    {"key": "ior_grw_3", "question": "Explain how this project was specifically designed to boost membership growth.", "expected": "Elaborate on targeted strategies within the project aimed at increasing JCI membership."}
                ]
            },
            {
                "title": "Sustained Impact and Future Enhancement",
                "weight": 10,
                "questions": [
                    {"key": "ior_sus_1", "question": "What long-term effects are anticipated from this project?", "expected": "Outline the expected sustainable impacts and how the project will continue to benefit JCI and its partners."},
                    {"key": "ior_sus_2", "question": "What modifications would you propose to enhance the project's outcomes?", "expected": "Suggest potential improvements or expansions for future projects based on learned experiences and outcomes."}
                ]
            }
        ]
    },
    {
        "code": "PROG_07_COMMUNITY_IMPACT",
        "name": "Program 07. Best Local Community Impact Program",
        "objective": "To promote economic and societal growth, extend the JCI Mission, enhance credibility with partners, and JCI brand recognition to develop Global Change-Makers.",
        "sections": [
            {
                "title": "Program Objectives and Economic Impact",
                "weight": 20,
                "questions": [
                    {"key": "com_obj_1", "question": "What were the primary goals of the program?", "expected": "Clearly articulate the main objectives of the program and how they align with JCI's mission of sustainable community development."},
                    {"key": "com_obj_2", "question": "Describe how the project prioritized economic development within the community, differentiating it from charitable or humanitarian initiatives.", "expected": "Detail the specific economic development activities undertaken and how they differ from short-term relief efforts."}
                ]
            },
            {
                "title": "Planning, Execution, and Financial Oversight",
                "weight": 15,
                "questions": [
                    {"key": "com_fin_1", "question": "Describe the execution process. How were the project's activities coordinated to align with the financial goals?", "expected": "Explain the planning and implementation strategies used to align project activities with financial objectives."},
                    {"key": "com_fin_2", "question": "What financial challenges were encountered, and how were they addressed during the implementation?", "expected": "Discuss any financial hurdles faced during the project and the strategies employed to overcome them."},
                    {"key": "com_fin_3", "question": "Evaluate the financial management throughout the project. How effectively were the budget and financial resources managed to achieve the desired outcomes?", "expected": "Assess the efficiency and effectiveness of the financial management practices utilized in the project."}
                ]
            },
            {
                "title": "Member Engagement and Value Creation",
                "weight": 20,
                "questions": [
                    {"key": "com_mem_1", "question": "What was the total member involvement, and what roles did they play?", "expected": "Detail the extent of member participation, the roles members played, and how this involvement contributed to the project's goals."},
                    {"key": "com_mem_2", "question": "In what ways did this program enhance the experience and benefits for your members?", "expected": "Describe how the project offered value to members, including personal growth, leadership development, or professional opportunities."}
                ]
            },
            {
                "title": "Brand Enhancement and Strategic Alignment",
                "weight": 15,
                "questions": [
                    {"key": "com_brd_1", "question": "How did the project boost the local visibility and credibility of the JCI brand?", "expected": "Evaluate how the project enhanced JCI's local brand presence."},
                    {"key": "com_brd_2", "question": "How did the project attract and increase awareness among potential future members?", "expected": "Discuss the project's impact on attracting new members and raising the organization's profile."},
                    {"key": "com_brd_3", "question": "How was this program aligned with the JCI Plan of Action and JCI's renewed focus on enterprising leadership?", "expected": "Explain how the project's initiatives are in sync with JCI's strategic goals and leadership focus."}
                ]
            },
            {
                "title": "Membership Growth and Organizational Benefits",
                "weight": 20,
                "questions": [
                    {"key": "com_grw_1", "question": "How did this project contribute to raising awareness and interest in JCI, potentially leading to candidate inquiries and engagement?", "expected": "Detail any increase in membership numbers or percentage attributed to the project."},
                    {"key": "com_grw_2", "question": "How did the Local Organization benefit from implementing this project?", "expected": "Discuss the broader benefits to the organization, such as enhanced network connections, increased operational capabilities, or improved organizational reputation."},
                    {"key": "com_grw_3", "question": "Explain how this project was specifically designed to boost membership growth.", "expected": "Elaborate on the strategic initiatives within the project aimed at increasing JCI membership."}
                ]
            },
            {
                "title": "Sustained Impact and Future Enhancements",
                "weight": 10,
                "questions": [
                    {"key": "com_sus_1", "question": "What long-term effects are anticipated from this project?", "expected": "Outline potential enduring benefits to the community and detail any plans aimed at ensuring these benefits continue."},
                    {"key": "com_sus_2", "question": "What were the key learnings from the project, and what were the biggest challenges that had to be overcome?", "expected": "Reflect on the major lessons learned and the obstacles faced during the project."},
                    {"key": "com_sus_3", "question": "What modifications would you propose to enhance the project's outcomes?", "expected": "Suggest specific actionable changes to improve future project implementations and outcomes."}
                ]
            }
        ]
    },
    {
        "code": "PROG_08_GLOBAL_GOALS",
        "name": "Program 08. Best Local Global Goals Project",
        "objective": "To promote projects run by JCI Local Organizations that work to advance the Global Goals for Sustainable Development, especially those linked to the JCI RISE initiative.",
        "sections": [
            {
                "title": "Program Objectives and Strategic Execution",
                "weight": 25,
                "questions": [
                    {"key": "sdg_obj_1", "question": "What were the primary objectives of the program?", "expected": "Clearly state the primary objectives, detailing how they align with specific UN Global Goals and the JCI mission."},
                    {"key": "sdg_obj_2", "question": "Describe the key strategies and methods used in the execution of the program.", "expected": "Explain the strategic approaches and methodologies employed, emphasizing innovation and alignment with global sustainability efforts."},
                    {"key": "sdg_obj_3", "question": "In what ways did the program cultivate enterprising young leaders for a changing world?", "expected": "Detail how the project fostered leadership skills among members, particularly in terms of sustainability and ethical leadership."},
                    {"key": "sdg_obj_4", "question": "How did this initiative align with the JCI Plan of Action and the strategic direction towards enterprising leadership?", "expected": "Discuss how the project integrates with JCI's broader strategic goals and the RISE initiative."}
                ]
            },
            {
                "title": "Planning, Execution, and Financial Oversight",
                "weight": 20,
                "questions": [
                    {"key": "sdg_fin_1", "question": "Describe the execution process. How were the project's activities coordinated to align with the financial goals?", "expected": "Provide insights into the planning and execution phases, showing how activities were strategically aligned with financial and sustainability objectives."},
                    {"key": "sdg_fin_2", "question": "How effectively were the budget and financial resources managed to achieve the desired outcomes?", "expected": "Evaluate the effectiveness of financial management, focusing on budget adherence and resource utilization."},
                    {"key": "sdg_fin_3", "question": "What was the financial outcome of the project, whether surplus or deficit? How will any financial surplus be reinvested to develop your local organization?", "expected": "Detail the financial results and plans for reinvestment to ensure the sustainability and growth of the organization."}
                ]
            },
            {
                "title": "Member Engagement and Value Creation",
                "weight": 20,
                "questions": [
                    {"key": "sdg_mem_1", "question": "What was the total member involvement, and what roles did they play?", "expected": "Describe the extent of member participation and their roles, emphasizing how the project facilitated member development and engagement in sustainability efforts."},
                    {"key": "sdg_mem_2", "question": "In what ways did this program enhance the experience and benefits for your members?", "expected": "Explain the benefits realized by members through their involvement, including personal and professional growth opportunities."}
                ]
            },
            {
                "title": "Brand Enhancement and Strategic Alignment",
                "weight": 15,
                "questions": [
                    {"key": "sdg_brd_1", "question": "How did the project boost the local visibility and credibility of the JCI brand?", "expected": "Discuss the strategies used to enhance local brand visibility and credibility, including outreach efforts and media engagement."},
                    {"key": "sdg_brd_2", "question": "In what ways did this project elevate JCI's visibility among corporate sponsors and government officials?", "expected": "Detail interactions with corporations and government entities, illustrating how these relationships benefited the JCI brand."},
                    {"key": "sdg_brd_3", "question": "How did the project attract and increase awareness among potential future members?", "expected": "Describe the outreach and recruitment strategies that successfully attracted new members and raised organizational awareness."}
                ]
            },
            {
                "title": "Membership Growth and Organizational Benefit",
                "weight": 10,
                "questions": [
                    {"key": "sdg_grw_1", "question": "What was the increase in members (number and percentage) attributed to this project?", "expected": "Provide specific figures on membership increases, supported by data and testimonials."},
                    {"key": "sdg_grw_2", "question": "How did the Local Organization benefit from implementing this project?", "expected": "Discuss the broader organizational benefits, such as strengthened community relations, improved internal structures, and enhanced reputation."}
                ]
            },
            {
                "title": "Sustained Impact and Future Enhancement",
                "weight": 10,
                "questions": [
                    {"key": "sdg_sus_1", "question": "What long-term effects are anticipated from this project?", "expected": "Outline the expected enduring benefits of the project, emphasizing sustainability and ongoing impact."},
                    {"key": "sdg_sus_2", "question": "What modifications would you propose to enhance the project's outcomes?", "expected": "Reflect on potential improvements, suggesting actionable changes to enhance the effectiveness and impact of future iterations."}
                ]
            }
        ]
    },
    {
        "code": "PROG_09_HUMAN_DUTIES",
        "name": "Program 09. Best International Human Duties Project",
        "objective": "To promote collaboration between JCI Local Organizations and outside of JCI to increase their impact by working with win-win external partnerships, especially BNI, AIESEC, WBAF, ICC and the United Nation that yield brand awareness, membership growth/retention and financial sustainability.",
        "sections": [
            {
                "title": "Alignment with the Principles of the Universal Declaration of Human Duties for Leaders",
                "weight": 20,
                "questions": [
                    {"key": "ihd_obj_1", "question": "What were the objectives of this initiative?", "expected": "Clearly articulate the main goals of the initiative and how they contribute to the principles of the Universal Declaration of Human Duties for Leaders."},
                    {"key": "ihd_obj_2", "question": "How does this initiative align with the principles of the Universal Declaration of Human Duties for Leaders?", "expected": "Detail how the project's activities and outcomes support and promote the principles such as Preserving Life, Serving Humanity, and Educating Yourself and Others."},
                    {"key": "ihd_obj_3", "question": "How does this project advance the mission of the Declaration to promote shared responsibilities in addressing global challenges?", "expected": "Describe the initiative's contributions towards global issues and shared responsibilities."},
                    {"key": "ihd_obj_4", "question": "Explain how this project is NOT a charity or humanitarian project but instead fosters leadership and responsibility.", "expected": "Distinguish the project's approach from charity, focusing on sustainable leadership development and responsibility."}
                ]
            },
            {
                "title": "Promoting Global Responsibility",
                "weight": 20,
                "questions": [
                    {"key": "ihd_res_1", "question": "Describe the social, environmental, or economic impact of this project.", "expected": "Provide specific examples of how the project addressed and impacted global challenges."},
                    {"key": "ihd_res_2", "question": "Which global challenge(s) did this project address (e.g., SDGs like Good Health and Well-being, Climate Action)?", "expected": "Identify and explain the Sustainable Development Goals or other global challenges targeted by the project."},
                    {"key": "ihd_res_3", "question": "What measurable outcomes or improvements were achieved in fostering global responsibility and collaboration?", "expected": "Detail the tangible results and metrics that demonstrate the project's impact on global responsibility."}
                ]
            },
            {
                "title": "Impact on the Local Organization's Brand Awareness",
                "weight": 20,
                "questions": [
                    {"key": "ihd_brd_1", "question": "Describe how your project helped raise awareness about the Universal Declaration of Human Duties for Leaders principles and align with JCI's brand identity on leadership development.", "expected": "Evaluate how the project enhanced local and wider community awareness of the declaration's principles."},
                    {"key": "ihd_brd_2", "question": "How did this initiative increase awareness of the declaration with corporate sponsors or government officials?", "expected": "Describe interactions and engagements that raised the project's profile among influential stakeholders."},
                    {"key": "ihd_brd_3", "question": "How did this initiative engage future members or promote long-term partnerships?", "expected": "Discuss strategies that attracted new members or fostered lasting collaborations."}
                ]
            },
            {
                "title": "Impact on the Local Organization's Membership Growth",
                "weight": 15,
                "questions": [
                    {"key": "ihd_grw_1", "question": "What was the final increase in members thanks to this project (number and %)?", "expected": "Provide specific figures demonstrating membership growth attributable to the initiative."},
                    {"key": "ihd_grw_2", "question": "How did this initiative target membership growth?", "expected": "Explain the methods used to attract new members through the project."},
                    {"key": "ihd_grw_3", "question": "How did the Local Organization benefit from running this initiative in terms of membership engagement or retention?", "expected": "Assess how the project improved member involvement and retention."}
                ]
            },
            {
                "title": "Impact on the Local Organization's Finances",
                "weight": 10,
                "questions": [
                    {"key": "ihd_fin_1", "question": "What was the financial surplus or loss of the initiative?", "expected": "Report the financial results, detailing whether the project resulted in a surplus or a deficit."},
                    {"key": "ihd_fin_2", "question": "How will the financial surplus (if any) be used to grow your Local Organization or promote the declaration principles further?", "expected": "Outline plans for reinvesting any surplus to further the organization's mission and the principles of the declaration."}
                ]
            },
            {
                "title": "Long-Term Impact of the Program",
                "weight": 10,
                "questions": [
                    {"key": "ihd_sus_1", "question": "What is the expected long-term impact of this initiative on your community, nation, or globally?", "expected": "Project the enduring benefits and legacy of the initiative in the broader context."},
                    {"key": "ihd_sus_2", "question": "How will this project continue to promote the principles of the Universal Declaration of Human Duties for Leaders in the future?", "expected": "Describe ongoing or planned activities that will sustain the initiative's momentum and alignment with the declaration."},
                    {"key": "ihd_sus_3", "question": "What changes or improvements would you make if this initiative were repeated to enhance its outcomes?", "expected": "Suggest potential modifications or expansions to improve the effectiveness and impact of future iterations."}
                ]
            }
        ]
    },
    {
        "code": "BOB_01_FLAGSHIP",
        "name": "BoB 01. Best National Flagship Program",
        "objective": "To promote the JCI Mission, Vision, and involve JCI members and Local Organizations from across the National Organization to help develop leaders for a changing world, projects that encourage enterprising leadership, enable strong internal organizational performance, and align with the new direction of JCI will be favored.",
        "sections": [
            {
                "title": "Strategic Implementation and Financial Oversight",
                "weight": 20,
                "questions": [
                    {"key": "bob_str_1", "question": "What were the primary objectives of the program?", "expected": "Clearly articulate the main goals and how they contribute to JCI's mission and vision."},
                    {"key": "bob_str_2", "question": "In what ways did the program cultivate enterprising young leaders for a changing world?", "expected": "Describe initiatives within the program aimed at developing leadership qualities among members."},
                    {"key": "bob_str_3", "question": "How did this initiative align with the JCI Plan of Action and the strategic direction towards enterprising leadership?", "expected": "Discuss how the program fits within JCI's broader strategic goals."},
                    {"key": "bob_str_4", "question": "What was the financial result of the project, and if a surplus occurred, how is it planned to be utilized to enhance the local organization?", "expected": "Detail the financial management and any plans for reinvestment."}
                ]
            },
            {
                "title": "Partnerships and Public Relations",
                "weight": 20,
                "questions": [
                    {"key": "bob_pr_1", "question": "What strategies were used to promote this program?", "expected": "Outline promotional methods and tools used in the campaign."},
                    {"key": "bob_pr_2", "question": "How effective was the promotional campaign? Please provide relevant performance figures.", "expected": "Evaluate the success of the promotional activities, supported by statistics."},
                    {"key": "bob_pr_3", "question": "Who were the partners involved in this program, and what roles did they play?", "expected": "List and describe the contribution of each partner organization, if applicable."}
                ]
            },
            {
                "title": "Local Participation and Leadership Engagement",
                "weight": 20,
                "questions": [
                    {"key": "bob_par_1", "question": "How many members participated in this program, both in total and as a percentage of the membership?", "expected": "Provide numbers and percentages to illustrate the level of engagement."},
                    {"key": "bob_par_2", "question": "How many local Board members were actively involved in the project?", "expected": "Detail the involvement of leadership figures and their roles within the program."}
                ]
            },
            {
                "title": "Brand Visibility and Future Member Engagement",
                "weight": 20,
                "questions": [
                    {"key": "bob_brd_1", "question": "How did the project attract and increase awareness among potential future members?", "expected": "Describe methods used to engage and attract potential members."},
                    {"key": "bob_brd_2", "question": "In what ways did this project elevate JCI's visibility among corporate sponsors and government officials?", "expected": "Highlight interactions with external bodies and their impact on JCI's visibility."},
                    {"key": "bob_brd_3", "question": "Describe how the project elevated the visibility of the JCI global brand among existing members.", "expected": "Assess the impact on brand recognition and perception among current members."}
                ]
            },
            {
                "title": "Membership Growth and Organizational Benefits",
                "weight": 10,
                "questions": [
                    {"key": "bob_grw_1", "question": "What was the increase in members (number and percentage) attributed to this project?", "expected": "Provide specific figures on membership increases, supported by data."},
                    {"key": "bob_grw_2", "question": "How did the Local Organization benefit from implementing this project?", "expected": "Discuss the broader impacts on the organization, such as strengthened capabilities and improved operational efficiency."},
                    {"key": "bob_grw_3", "question": "Explain how this project was specifically designed to boost membership growth.", "expected": "Elaborate on targeted strategies within the project aimed at increasing JCI membership."}
                ]
            },
            {
                "title": "Sustained Impact and Future Enhancements",
                "weight": 10,
                "questions": [
                    {"key": "bob_sus_1", "question": "What long-term effects are anticipated from this project?", "expected": "Outline the expected sustainable impacts and how the project will continue to benefit JCI and its members."},
                    {"key": "bob_sus_2", "question": "What modifications would you propose to enhance the project's outcomes?", "expected": "Suggest potential improvements or expansions for future projects based on learned experiences and outcomes."}
                ]
            }
        ]
    },
    {
        "code": "BOB_03_NEW_LO",
        "name": "BoB 03. Most Outstanding New Local Organization",
        "objective": "To promote JCI National Organizations focused on the growth and continued development of the JCI movement throughout the nation.",
        "sections": [
            {
                "title": "Overall Organizational Impact",
                "weight": 25,
                "questions": [
                    {"key": "nlo_imp_1", "question": "What was the net increase in membership over the last year (both in numbers and percentage)?", "expected": "Provide specific data demonstrating the growth in membership."},
                    {"key": "nlo_imp_2", "question": "Describe the level of brand awareness generated by the organization among government, business, and civil society partners.", "expected": "Detail the strategies and outcomes in enhancing brand visibility and recognition across key sectors."},
                    {"key": "nlo_imp_3", "question": "What was the financial outcome for the organization—surplus or deficit?", "expected": "Report the financial results, highlighting how surpluses or deficits were managed and their impact on organizational sustainability."}
                ]
            },
            {
                "title": "Membership Recruitment and Growth",
                "weight": 20,
                "questions": [
                    {"key": "nlo_rec_1", "question": "What specific goals did your organization set for membership growth this year?", "expected": "State the targeted growth figures and rationale behind these goals."},
                    {"key": "nlo_rec_2", "question": "Describe the key recruitment strategies implemented to attract new members.", "expected": "Explain the methods used to engage potential members and the innovative approaches taken."},
                    {"key": "nlo_rec_3", "question": "What tools or platforms were most effective in your membership recruitment efforts?", "expected": "Identify the most successful tools or platforms and why they were effective."},
                    {"key": "nlo_rec_4", "question": "How did you measure the success of your recruitment strategies?", "expected": "Discuss the metrics or indicators used to evaluate recruitment efforts."}
                ]
            },
            {
                "title": "Strategic Alignment and Leadership Development",
                "weight": 20,
                "questions": [
                    {"key": "nlo_str_1", "question": "How did your organization develop enterprising young leaders for this changing world?", "expected": "Describe the training programs or initiatives aimed at leadership development."},
                    {"key": "nlo_str_2", "question": "How did your organization's activities align with the JCI Plan of Action and the strategic direction towards enterprising leadership?", "expected": "Highlight how the organization's activities support and advance JCI's strategic objectives."}
                ]
            },
            {
                "title": "Development and Economic Impact Initiatives",
                "weight": 20,
                "questions": [
                    {"key": "nlo_dev_1", "question": "How many training sessions and RISE-related economic development projects were organized this year?", "expected": "Provide a count and brief description of key sessions and projects."},
                    {"key": "nlo_dev_2", "question": "Can you describe the top three successful training sessions and the main objectives of the RISE economic development projects?", "expected": "Detail the aims and successes of these initiatives."},
                    {"key": "nlo_dev_3", "question": "What was the level of member participation in these initiatives?", "expected": "Quantify participation rates and discuss engagement levels."},
                    {"key": "nlo_dev_4", "question": "How did these initiatives enhance brand awareness among key stakeholders such as government, business, and civil society partners?", "expected": "Evaluate the effect of these projects on enhancing JCI's visibility."},
                    {"key": "nlo_dev_5", "question": "Describe the impact of these initiatives on rebuilding economies, enhancing professional skills, and promoting youth entrepreneurship.", "expected": "Summarize the broader impacts on communities and sectors involved."}
                ]
            },
            {
                "title": "International Development and Outreach",
                "weight": 15,
                "questions": [
                    {"key": "nlo_int_1", "question": "How did your organization facilitate international collaboration?", "expected": "Describe the mechanisms and successes in fostering global partnerships."},
                    {"key": "nlo_int_2", "question": "Describe your organization's twinning activities and the partnerships they fostered.", "expected": "Highlight the scope and outcomes of twinning initiatives."},
                    {"key": "nlo_int_3", "question": "Evaluate the impact of these international activities on JCI brand awareness.", "expected": "Assess how international engagements have elevated JCI's global presence."},
                    {"key": "nlo_int_4", "question": "What strategies were employed to enhance JCI's visibility globally?", "expected": "Outline the approaches taken to promote JCI on the international stage."},
                    {"key": "nlo_int_5", "question": "How many members from your organization attended the JCI World Congress?", "expected": "Provide attendance figures and discuss the significance of participation."}
                ]
            }
        ]
    },
    {
        "code": "BOB_04_MOST_OUTSTANDING_LO",
        "name": "BoB 04. Most Outstanding Local Organization",
        "objective": "To promote a JCI Local Organization that does exceptional work carrying out the JCI Mission.",
        "sections": [
            {
                "title": "Overall Organizational Impact",
                "weight": 25,
                "questions": [
                    {"key": "olo_imp_1", "question": "What was the net increase in membership over the last year (both in numbers and percentage)?", "expected": "Provide specific data demonstrating the growth in membership."},
                    {"key": "olo_imp_2", "question": "Describe the level of brand awareness generated by the organization among government, business, and civil society partners.", "expected": "Detail the strategies and outcomes in enhancing brand visibility and recognition across key sectors."},
                    {"key": "olo_imp_3", "question": "What was the financial outcome for the organization—surplus or deficit?", "expected": "Report the financial results, highlighting how surpluses or deficits were managed and their impact on organizational sustainability."}
                ]
            },
            {
                "title": "Membership Recruitment and Growth",
                "weight": 20,
                "questions": [
                    {"key": "olo_rec_1", "question": "What specific goals did your organization set for membership growth this year?", "expected": "State the targeted growth figures and rationale behind these goals."},
                    {"key": "olo_rec_2", "question": "Describe the key recruitment strategies implemented to attract new members.", "expected": "Explain the methods used to engage potential members and the innovative approaches taken."},
                    {"key": "olo_rec_3", "question": "What tools or platforms were most effective in your membership recruitment efforts?", "expected": "Identify the most successful tools or platforms and why they were effective."},
                    {"key": "olo_rec_4", "question": "How did you measure the success of your recruitment strategies?", "expected": "Discuss the metrics or indicators used to evaluate recruitment efforts."}
                ]
            },
            {
                "title": "Strategic Alignment and Leadership Development",
                "weight": 20,
                "questions": [
                    {"key": "olo_str_1", "question": "How did your organization develop enterprising young leaders for this changing world?", "expected": "Describe the training programs or initiatives aimed at leadership development."},
                    {"key": "olo_str_2", "question": "How did your organization's activities align with the JCI Plan of Action and the strategic direction towards enterprising leadership?", "expected": "Highlight how the organization's activities support and advance JCI's strategic objectives."}
                ]
            },
            {
                "title": "Development and Economic Impact Initiatives",
                "weight": 20,
                "questions": [
                    {"key": "olo_dev_1", "question": "How many training sessions and RISE-related economic development projects were organized this year?", "expected": "Provide a count and brief description of key sessions and projects."},
                    {"key": "olo_dev_2", "question": "Can you describe the top three successful training sessions and the main objectives of the RISE economic development projects?", "expected": "Detail the aims and successes of these initiatives."},
                    {"key": "olo_dev_3", "question": "What was the level of member participation in these initiatives?", "expected": "Quantify participation rates and discuss engagement levels."},
                    {"key": "olo_dev_4", "question": "How did these initiatives enhance brand awareness among key stakeholders such as government, business, and civil society partners?", "expected": "Evaluate the effect of these projects on enhancing JCI's visibility."},
                    {"key": "olo_dev_5", "question": "Describe the impact of these initiatives on rebuilding economies, enhancing professional skills, and promoting youth entrepreneurship.", "expected": "Summarize the broader impacts on communities and sectors involved."}
                ]
            },
            {
                "title": "International Development and Outreach",
                "weight": 15,
                "questions": [
                    {"key": "olo_int_1", "question": "How did your organization facilitate international collaboration?", "expected": "Describe the mechanisms and successes in fostering global partnerships."},
                    {"key": "olo_int_2", "question": "Describe your organization's twinning activities and the partnerships they fostered.", "expected": "Highlight the scope and outcomes of twinning initiatives."},
                    {"key": "olo_int_3", "question": "Evaluate the impact of these international activities on JCI brand awareness.", "expected": "Assess how international engagements have elevated JCI's global presence."},
                    {"key": "olo_int_4", "question": "What strategies were employed to enhance JCI's visibility globally?", "expected": "Outline the approaches taken to promote JCI on the international stage."},
                    {"key": "olo_int_5", "question": "How many members from your organization attended the JCI World Congress?", "expected": "Provide attendance figures and discuss the significance of participation."}
                ]
            }
        ]
    },
    {
        "code": "BOB_05_NEW_MEMBER",
        "name": "BoB 05. Most Outstanding New Member",
        "objective": "To promote a JCI member that joined the organization during the eligible timeframe and has done exceptional work carrying out the JCI Mission.",
        "extra_opening_field": {
            "key": "candidate_full_name",
            "label": "Mention One Name For the Candidate",
            "type": "text",
            "placeholder": "Nama lengkap kandidat New Member yang dinominasikan..."
        },
        "sections": [
            {
                "title": "Impact and Leadership within the Local Organization",
                "weight": 25,
                "questions": [
                    {"key": "nm_imp_1", "question": "How has this member demonstrated enterprising leadership within the Local Organization?", "expected": "Describe the member's leadership approach and specific initiatives they have led or significantly contributed to."},
                    {"key": "nm_imp_2", "question": "What specific responsibilities has this person undertaken as a JCI member?", "expected": "Detail the roles and responsibilities the member has assumed within JCI and how these have supported organizational goals."},
                    {"key": "nm_imp_3", "question": "In what ways have this member's contributions positively impacted their Local Organization?", "expected": "Provide examples of tangible impacts, such as project successes, membership growth, or enhanced community reputation."}
                ]
            },
            {
                "title": "Excellence in Training, Business, and JCI RISE Initiatives",
                "weight": 25,
                "questions": [
                    {"key": "nm_trn_1", "question": "How has this member excelled in JCI training programs?", "expected": "Highlight the member's achievements and participation in various training programs, emphasizing any leadership roles or accolades received."},
                    {"key": "nm_trn_2", "question": "Provide examples of how this member has excelled in promoting business, entrepreneurship, and networking initiatives.", "expected": "Describe the member's involvement in business-related projects or events and the outcomes of these efforts."},
                    {"key": "nm_trn_3", "question": "Describe the member's involvement and leadership in promoting the JCI RISE initiative.", "expected": "Explain the member's contributions to RISE projects, including roles played and the impact of their work."}
                ]
            },
            {
                "title": "Engagement in JCI Events",
                "weight": 25,
                "questions": [
                    {"key": "nm_evt_1", "question": "In what ways has this member actively participated in international JCI events? Provide specific examples.", "expected": "Detail the member's involvement in international events, including roles, contributions, and the significance of their participation."},
                    {"key": "nm_evt_2", "question": "Describe the member's role and involvement in local JCI events, highlighting any leadership roles or initiatives they have contributed to.", "expected": "Outline the member's activities at local events and the impact of their involvement."},
                    {"key": "nm_evt_3", "question": "How has the member's participation enriched or enhanced these events, both locally and internationally?", "expected": "Evaluate how the member's efforts have added value to the events and their outcomes."}
                ]
            },
            {
                "title": "Demonstration of JCI Values in Professional and Personal Life",
                "weight": 25,
                "questions": [
                    {"key": "nm_val_1", "question": "How does this member incorporate JCI values into their daily professional activities within JCI?", "expected": "Describe how the member integrates JCI values into their professional endeavors and decision-making processes."},
                    {"key": "nm_val_2", "question": "Can you provide examples of how this member's actions reflect the JCI Plan of Action and demonstrate a commitment to enterprising leadership?", "expected": "Provide specific instances where the member's actions align with JCI's strategic goals."},
                    {"key": "nm_val_3", "question": "In what specific ways does this member exemplify JCI values in their personal interactions and community engagements?", "expected": "Discuss how the member's personal conduct promotes JCI values and impacts the community positively."},
                    {"key": "nm_val_4", "question": "How do these actions inspire and influence others in both their JCI chapter and the wider community?", "expected": "Assess the broader influence of the member's actions on others within and outside JCI."}
                ]
            }
        ]
    },
    {
        "code": "BOB_06_MEMBER",
        "name": "BoB 06. Most Outstanding Member",
        "objective": "To promote a JCI Member that does exceptional work carrying out the JCI Mission.",
        "extra_opening_field": {
            "key": "candidate_full_name",
            "label": "Mention One Name For the Candidate",
            "type": "text",
            "placeholder": "Nama lengkap kandidat Member yang dinominasikan..."
        },
        "sections": [
            {
                "title": "Impact and Leadership within the Local and National Organization",
                "weight": 30,
                "questions": [
                    {"key": "mem_imp_1", "question": "How has this member demonstrated enterprising leadership within the Local Organization?", "expected": "Describe the member's leadership approach and specific initiatives they have led or significantly contributed to, highlighting innovative aspects."},
                    {"key": "mem_imp_2", "question": "What specific responsibilities has this person undertaken as a JCI member?", "expected": "Detail the roles and responsibilities the member has assumed within JCI, showing how these have supported organizational goals."},
                    {"key": "mem_imp_3", "question": "In what ways have this member's contributions positively impacted their Local Organization?", "expected": "Provide examples of tangible impacts, such as project successes, membership growth, or enhanced community reputation."}
                ]
            },
            {
                "title": "Engagement in JCI Events",
                "weight": 30,
                "questions": [
                    {"key": "mem_evt_1", "question": "In what ways has this member actively participated in international JCI events? Provide specific examples.", "expected": "Detail the member's involvement in international events, including roles, contributions, and the significance of their participation."},
                    {"key": "mem_evt_2", "question": "Describe the member's role and involvement in local JCI events, highlighting any leadership roles or initiatives they have contributed to.", "expected": "Outline the member's activities at local events and the impact of their involvement."},
                    {"key": "mem_evt_3", "question": "How has the member's participation enriched or enhanced these events, both locally and internationally?", "expected": "Evaluate how the member's efforts have added value to the events and their outcomes."}
                ]
            },
            {
                "title": "Demonstration of JCI Values in Professional and Personal Life",
                "weight": 40,
                "questions": [
                    {"key": "mem_val_1", "question": "How does this member incorporate JCI values into their daily professional activities within JCI?", "expected": "Describe how the member integrates JCI values into their professional endeavors and decision-making processes."},
                    {"key": "mem_val_2", "question": "Can you provide examples of how this member's actions reflect the JCI Plan of Action and demonstrate a commitment to enterprising leadership?", "expected": "Provide specific instances where the member's actions align with JCI's strategic goals."},
                    {"key": "mem_val_3", "question": "In what specific ways does this member exemplify JCI values in their personal interactions and community engagements?", "expected": "Discuss how the member's personal conduct promotes JCI values and impacts the community positively."},
                    {"key": "mem_val_4", "question": "How do these actions inspire and influence others in both their JCI chapter and the wider community?", "expected": "Assess the broader influence of the member's actions on others within and outside JCI."}
                ]
            }
        ]
    },
    {
        "code": "BOB_07_LOCAL_PRESIDENT",
        "name": "BoB 07. Most Outstanding Local President",
        "objective": "To promote a JCI Local President that held office during the eligible timeframe that served as an exceptional leader in the organization and their community.",
        "extra_opening_field": {
            "key": "president_nomination_reason",
            "label": "Give us the reason why your president gets this awarding",
            "type": "textarea",
            "placeholder": "Jelaskan alasan utama mengapa Local President Anda layak menerima penghargaan ini..."
        },
        "sections": [
            {
                "title": "Leadership, Motivation, and Impact",
                "weight": 25,
                "questions": [
                    {"key": "lp_ldr_1", "question": "How did the Local President drive brand awareness, membership growth, and financial sustainability? Provide specific examples.", "expected": "Describe strategies and outcomes related to enhancing the chapter's visibility, increasing membership, and achieving financial goals."},
                    {"key": "lp_ldr_2", "question": "Give an example of how this Local President demonstrated enterprising leadership within the organization.", "expected": "Detail specific initiatives or decisions that showcase innovative and proactive leadership."},
                    {"key": "lp_ldr_3", "question": "Describe a situation where this Local President notably motivated and inspired members.", "expected": "Share an impactful story or instance demonstrating the president's ability to uplift and energize the membership."}
                ]
            },
            {
                "title": "Organizational Contributions and Responsibilities",
                "weight": 20,
                "questions": [
                    {"key": "lp_org_1", "question": "How did the Local President organize and empower their board to enhance efficiency and inspire collective responsibility, and what additional responsibilities did they personally take on as a JCI member?", "expected": "Explain the methods used to improve organizational structure and the president's personal contributions beyond their role."},
                    {"key": "lp_org_2", "question": "In what ways have this Local President's leadership strategies and support positively impacted their Local Organization?", "expected": "Assess the broader effects of the president's leadership on the organization's success and morale."}
                ]
            },
            {
                "title": "Engagement and Leadership in JCI Events",
                "weight": 20,
                "questions": [
                    {"key": "lp_evt_1", "question": "How has the Local President actively led and contributed to events and projects within their own Local Organization? Provide examples of how they provided inspiration, motivation, or strategic direction when needed.", "expected": "Detail significant events or projects the president has led, highlighting their leadership style and effectiveness."},
                    {"key": "lp_evt_2", "question": "Describe the Local President's participation and presence in initiatives and events at local, regional, national, and international levels.", "expected": "Provide examples of the president's active involvement across various JCI levels, illustrating their commitment to the broader JCI community."}
                ]
            },
            {
                "title": "Demonstration of JCI Values and Strategic Alignment",
                "weight": 20,
                "questions": [
                    {"key": "lp_val_1", "question": "In what ways does this Local President embody JCI values during JCI activities?", "expected": "Discuss how the president integrates JCI values into their leadership and decision-making processes."},
                    {"key": "lp_val_2", "question": "How has the Local President promoted the JCI RISE initiative?", "expected": "Detail the president's efforts in advancing this specific initiative within their chapter."},
                    {"key": "lp_val_3", "question": "How do this Local President's actions align with the JCI Plan of Action and JCI's direction towards enterprising leadership? Describe how this Local President exemplifies JCI values in their personal life.", "expected": "Evaluate how the president's actions reflect JCI's strategic goals and personal life alignment with JCI values."}
                ]
            },
            {
                "title": "Innovative Leadership and Organizational Resilience",
                "weight": 15,
                "questions": [
                    {"key": "lp_inn_1", "question": "What significant challenges did the Local President encounter during their tenure, and how were they effectively managed?", "expected": "Describe major obstacles and the president's strategies for overcoming them."},
                    {"key": "lp_inn_2", "question": "What innovative approaches did the Local President employ to navigate and resolve organizational challenges?", "expected": "Highlight innovative solutions and their impacts on the organization."},
                    {"key": "lp_inn_3", "question": "In what ways have these innovations driven the Local Organization towards long-term goals and enhanced its sustainability?", "expected": "Discuss how the president's initiatives have positioned the organization for future success."},
                    {"key": "lp_inn_4", "question": "Can you provide an example of how the Local President cultivated an environment that encourages innovation and continuous improvement among members?", "expected": "Share an example illustrating the president's efforts to foster a progressive and improvement-oriented organizational culture."}
                ]
            }
        ]
    },
    {
        "code": "SEN_01_MOST_ACTIVE",
        "name": "Senator 01. Most Active Senator Award",
        "objective": "To recognize a JCI Senator who demonstrates exceptional engagement and active participation in JCI activities, Senate programs, and community service throughout the eligible timeframe.",
        "extra_opening_field": {
            "key": "senator_nomination_reason",
            "label": "Give us the reason why this senator deserves this award",
            "type": "textarea",
            "placeholder": "Jelaskan alasan utama mengapa JCI Senator ini layak meraih Most Active Senator Award..."
        },
        "sections": [
            {
                "title": "Active Participation in JCI Senate Activities",
                "weight": 25,
                "questions": [
                    {"key": "sen_act_1", "question": "How many JCI Senate meetings, events, and programs did the senator attend during the eligible period? Provide specific attendance records and participation details.", "expected": "Document attendance at local, regional, national, and international Senate meetings, including active participation in discussions, committees, and decision-making processes."},
                    {"key": "sen_act_2", "question": "Describe the senator's involvement in Senate committees, working groups, or special projects.", "expected": "Detail specific roles taken in Senate organizational activities, leadership positions held, and contributions to Senate governance and programming."},
                    {"key": "sen_act_3", "question": "What initiatives did the senator personally lead or champion within the Senate organization?", "expected": "Highlight specific programs, projects, or initiatives that the senator initiated, managed, or significantly contributed to within the Senate structure."}
                ]
            },
            {
                "title": "Engagement with Active JCI Members and Chapters",
                "weight": 20,
                "questions": [
                    {"key": "sen_eng_1", "question": "How frequently and effectively did the senator engage with active JCI members and local organizations?", "expected": "Provide examples of mentoring relationships, advisory roles, training sessions conducted, and ongoing support provided to active members and chapters."},
                    {"key": "sen_eng_2", "question": "Describe specific instances where the senator provided guidance, training, or support to JCI members or chapters.", "expected": "Document formal and informal mentoring activities, training programs delivered, consultation services provided, and problem-solving assistance offered."},
                    {"key": "sen_eng_3", "question": "What was the impact of the senator's engagement on member development and chapter performance?", "expected": "Measure and describe the outcomes of the senator's involvement, including member skill development, chapter improvements, and successful project implementations."}
                ]
            },
            {
                "title": "Community and Civic Involvement",
                "weight": 20,
                "questions": [
                    {"key": "sen_com_1", "question": "Detail the senator's active participation in community service, civic organizations, and public service during the eligible period.", "expected": "List community boards, volunteer activities, civic leadership roles, and public service commitments that demonstrate continued adherence to JCI values."},
                    {"key": "sen_com_2", "question": "How did the senator represent JCI values and mission in their community activities?", "expected": "Explain how the senator's community involvement reflected JCI principles and enhanced the organization's public image."},
                    {"key": "sen_com_3", "question": "Provide examples of how the senator's community activities aligned with and supported the JCI mission.", "expected": "Connect community service activities to JCI's mission of developing leadership and creating positive change."}
                ]
            },
            {
                "title": "Professional and Personal Development Activities",
                "weight": 15,
                "questions": [
                    {"key": "sen_dev_1", "question": "What training programs, conferences, or development activities did the senator participate in or facilitate during the eligible period?", "expected": "List professional development activities, JCI training programs attended or delivered, and continuous learning initiatives."},
                    {"key": "sen_dev_2", "question": "How did the senator contribute to the professional development of other JCI members or senators?", "expected": "Describe training sessions conducted, workshops facilitated, and knowledge transfer activities."}
                ]
            },
            {
                "title": "Innovation and Initiative in Senate Activities",
                "weight": 10,
                "questions": [
                    {"key": "sen_inn_1", "question": "What new ideas, programs, or improvements did the senator introduce to enhance Senate effectiveness or engagement?", "expected": "Detail innovative approaches, new program concepts, technology implementations, or process improvements introduced by the senator."},
                    {"key": "sen_inn_2", "question": "How did the senator adapt to challenges and find creative solutions within the Senate organization?", "expected": "Provide examples of problem-solving, adaptation to changing circumstances, and innovative responses to organizational challenges."}
                ]
            },
            {
                "title": "Communication and Networking",
                "weight": 10,
                "questions": [
                    {"key": "sen_net_1", "question": "How effectively did the senator communicate and network within the JCI community during the eligible period?", "expected": "Describe communication skills demonstrated, networking activities, relationship building, and collaborative efforts with other senators and JCI members."},
                    {"key": "sen_net_2", "question": "What role did the senator play in fostering connections between different levels of the JCI organization?", "expected": "Explain bridge-building activities between local, national, and international JCI entities."}
                ]
            }
        ]
    },
    {
        "code": "SEN_02_MOST_OUTSTANDING",
        "name": "Senator 02. Most Outstanding Senator Award",
        "objective": "To honor a JCI Senator who exemplifies the highest standards of leadership, service, and commitment to JCI values, demonstrating exceptional achievement and impact during the eligible timeframe.",
        "extra_opening_field": {
            "key": "senator_nomination_reason",
            "label": "Give us the reason why this senator deserves this award",
            "type": "textarea",
            "placeholder": "Jelaskan alasan utama mengapa JCI Senator ini layak meraih Most Outstanding Senator Award..."
        },
        "sections": [
            {
                "title": "Exceptional Leadership and Impact",
                "weight": 30,
                "questions": [
                    {"key": "sen_out_1", "question": "Describe the most significant leadership roles and achievements the senator demonstrated during the eligible period.", "expected": "Detail high-impact leadership positions, major accomplishments, and measurable outcomes that demonstrate exceptional leadership capability and results."},
                    {"key": "sen_out_2", "question": "How did the senator's leadership influence and inspire others within and beyond the JCI community?", "expected": "Provide examples of transformational leadership, mentoring success stories, and instances where the senator's influence created positive change in individuals or organizations."},
                    {"key": "sen_out_3", "question": "What innovative approaches or solutions did the senator implement that had lasting impact?", "expected": "Highlight creative problem-solving, breakthrough initiatives, and sustainable solutions that demonstrate exceptional thinking and execution."}
                ]
            },
            {
                "title": "Commitment to JCI Values and Mission",
                "weight": 25,
                "questions": [
                    {"key": "sen_val_1", "question": "How has the senator consistently exemplified JCI values in both professional and personal life during the eligible period?", "expected": "Provide concrete examples of how the senator embodies faith, brotherhood, free enterprise, law and order, individual worth, and service to humanity in daily activities."},
                    {"key": "sen_val_2", "question": "Describe specific actions the senator took to advance the JCI mission of developing leadership and creating positive change.", "expected": "Detail programs, initiatives, or activities that directly contributed to leadership development and positive community impact."},
                    {"key": "sen_val_3", "question": "In what ways did the senator promote and protect the JCI brand and reputation?", "expected": "Explain efforts to enhance JCI's public image, defend organizational values, and represent JCI positively in various forums."}
                ]
            },
            {
                "title": "Service to Community and Society",
                "weight": 20,
                "questions": [
                    {"key": "sen_srv_1", "question": "Detail the senator's outstanding contributions to community development and social betterment during the eligible period.", "expected": "Document significant community service projects, social impact initiatives, and civic leadership roles that created measurable positive change."},
                    {"key": "sen_srv_2", "question": "How did the senator address critical community needs or social challenges?", "expected": "Describe specific problems addressed, solutions implemented, and outcomes achieved in addressing community or societal issues."},
                    {"key": "sen_srv_3", "question": "What recognition or awards has the senator received for community service or professional achievements?", "expected": "List honors, awards, recognition, or acknowledgments received for exceptional service or professional excellence."}
                ]
            },
            {
                "title": "Support and Development of JCI Movement",
                "weight": 15,
                "questions": [
                    {"key": "sen_sup_1", "question": "How did the senator contribute to the growth and development of the JCI organization during the eligible period?", "expected": "Describe contributions to organizational development, membership growth, program enhancement, and institutional strengthening."},
                    {"key": "sen_sup_2", "question": "What role did the senator play in developing current and future JCI leaders?", "expected": "Detail mentoring activities, training contributions, and leadership development initiatives that helped develop others."},
                    {"key": "sen_sup_3", "question": "Describe the senator's involvement in JCI events, conferences, and special programs.", "expected": "Document participation in and contributions to major JCI events, including planning, execution, and follow-up activities."}
                ]
            },
            {
                "title": "Global Perspective and International Cooperation",
                "weight": 10,
                "questions": [
                    {"key": "sen_glb_1", "question": "How did the senator demonstrate global thinking and international cooperation during the eligible period?", "expected": "Provide examples of international collaboration, cross-cultural initiatives, and global perspective in addressing challenges."},
                    {"key": "sen_glb_2", "question": "What contributions did the senator make to international JCI activities or programs?", "expected": "Detail involvement in international events, cross-border projects, and global JCI initiatives."}
                ]
            }
        ]
    },
    {
        "code": "SEN_03_CHAPTER_SUPPORTING",
        "name": "Senator 03. Most Chapter Supporting Senator Award",
        "objective": "To recognize a JCI Senator who provides exceptional support, guidance, and assistance to local JCI chapters, demonstrating outstanding commitment to chapter development and success.",
        "extra_opening_field": {
            "key": "senator_nomination_reason",
            "label": "Give us the reason why this senator deserves this award",
            "type": "textarea",
            "placeholder": "Jelaskan alasan utama mengapa JCI Senator ini layak meraih Most Chapter Supporting Senator Award..."
        },
        "sections": [
            {
                "title": "Direct Chapter Support and Mentoring",
                "weight": 30,
                "questions": [
                    {"key": "sen_chp_1", "question": "How many local chapters did the senator actively support during the eligible period, and what was the nature of this support?", "expected": "Provide specific details about chapters supported, types of assistance provided, frequency of interaction, and duration of support relationships."},
                    {"key": "sen_chp_2", "question": "Describe specific mentoring relationships the senator established with chapter leaders and members.", "expected": "Detail formal and informal mentoring arrangements, outcomes achieved, and testimonials from mentees about the value of guidance received."},
                    {"key": "sen_chp_3", "question": "What training, workshops, or development programs did the senator provide to chapter members?", "expected": "List training sessions conducted, topics covered, number of participants, and measurable improvements in chapter capabilities or member skills."}
                ]
            },
            {
                "title": "Chapter Development and Growth Impact",
                "weight": 25,
                "questions": [
                    {"key": "sen_gro_1", "question": "Provide measurable evidence of how the senator's support contributed to chapter growth, retention, and performance.", "expected": "Present specific metrics such as membership growth, retention rates, project success rates, and awards won by supported chapters."},
                    {"key": "sen_gro_2", "question": "How did the senator help chapters overcome challenges or crises during the eligible period?", "expected": "Describe specific problems addressed, solutions provided, and successful outcomes achieved through the senator's intervention and support."},
                    {"key": "sen_gro_3", "question": "What role did the senator play in helping chapters achieve their strategic goals and objectives?", "expected": "Detail the senator's contributions to strategic planning, goal setting, and objective achievement in supported chapters."}
                ]
            },
            {
                "title": "Resource Sharing and Knowledge Transfer",
                "weight": 20,
                "questions": [
                    {"key": "sen_res_1", "question": "How did the senator share expertise, resources, and best practices with local chapters?", "expected": "Document specific knowledge transfer activities, resource sharing initiatives, and best practice dissemination efforts."},
                    {"key": "sen_res_2", "question": "What materials, tools, or resources did the senator develop or provide to support chapter operations?", "expected": "List guides, templates, training materials, or other resources created or shared to enhance chapter effectiveness."},
                    {"key": "sen_res_3", "question": "Describe the senator's role in connecting chapters with external resources, sponsors, or partnership opportunities.", "expected": "Provide examples of introductions made, partnerships facilitated, and resource connections established."}
                ]
            },
            {
                "title": "Program and Project Support",
                "weight": 15,
                "questions": [
                    {"key": "sen_prg_1", "question": "How did the senator assist chapters in planning, executing, and evaluating their programs and projects?", "expected": "Detail specific support provided in project management, planning assistance, execution guidance, and evaluation processes."},
                    {"key": "sen_prg_2", "question": "What role did the senator play in helping chapters develop successful award-winning projects?", "expected": "Describe contributions to project conception, development, implementation, and recognition achievement."},
                    {"key": "sen_prg_3", "question": "Describe the senator's involvement in helping chapters participate in JCI competitions and awards programs.", "expected": "Detail assistance provided in award applications, project documentation, and competition preparation."}
                ]
            },
            {
                "title": "Organizational Development Support",
                "weight": 10,
                "questions": [
                    {"key": "sen_org_1", "question": "How did the senator help chapters improve their organizational structure, governance, and operational efficiency?", "expected": "Describe contributions to constitutional development, board training, meeting management, and operational improvement."},
                    {"key": "sen_org_2", "question": "What assistance did the senator provide in chapter leadership development and succession planning?", "expected": "Detail efforts to develop future chapter leaders and ensure organizational continuity."}
                ]
            }
        ]
    },
    {
        "code": "SEN_04_TOP_RECRUITER",
        "name": "Senator 04. Top Recruiter Senator Award",
        "objective": "To recognize a JCI Senator who demonstrates exceptional success in recruiting new JCI members and promoting JCI membership, contributing significantly to organizational growth and expansion.",
        "extra_opening_field": {
            "key": "senator_nomination_reason",
            "label": "Give us the reason why this senator deserves this award",
            "type": "textarea",
            "placeholder": "Jelaskan alasan utama mengapa JCI Senator ini layak meraih Top Recruiter Senator Award..."
        },
        "sections": [
            {
                "title": "Direct Recruitment Results",
                "weight": 35,
                "questions": [
                    {"key": "sen_rec_1", "question": "How many new members did the senator personally recruit or directly sponsor during the eligible period?", "expected": "Provide specific numbers of new members recruited, including their names, chapters joined, and current membership status to demonstrate successful recruitment outcomes."},
                    {"key": "sen_rec_2", "question": "What was the retention rate of members recruited by the senator, and how does this compare to organizational averages?", "expected": "Present retention statistics for recruited members, including length of membership, activity levels, and continued engagement to show quality of recruitment."},
                    {"key": "sen_rec_3", "question": "Describe the diversity and quality of individuals recruited by the senator.", "expected": "Detail the professional backgrounds, leadership potential, and community standing of recruited members, showing the senator's ability to attract high-caliber candidates."}
                ]
            },
            {
                "title": "Recruitment Strategies and Innovation",
                "weight": 25,
                "questions": [
                    {"key": "sen_str_1", "question": "What innovative recruitment methods, techniques, or strategies did the senator develop or implement?", "expected": "Describe creative approaches to membership recruitment, including new techniques, technologies, or strategies that proved effective in attracting members."},
                    {"key": "sen_str_2", "question": "How did the senator adopt recruitment approaches to reach different demographics or market segments?", "expected": "Explain targeted recruitment efforts for specific professional groups, age ranges, or community segments, showing strategic thinking and adaptability."},
                    {"key": "sen_str_3", "question": "What promotional materials, presentations, or tools did the senator create to support recruitment efforts?", "expected": "Detail recruitment resources developed, including presentations, brochures, digital content, or other materials used to promote JCI membership."}
                ]
            },
            {
                "title": "Support for Organizational Recruitment Efforts",
                "weight": 20,
                "questions": [
                    {"key": "sen_spr_1", "question": "How did the senator contribute to chapter or national organization recruitment campaigns and initiatives?", "expected": "Describe participation in organized recruitment drives, membership campaigns, and collaborative recruitment efforts at various organizational levels."},
                    {"key": "sen_spr_2", "question": "What training or guidance did the senator provide to help others improve their recruitment skills?", "expected": "Detail recruitment training sessions conducted, mentoring provided to other recruiters, and knowledge sharing activities related to membership development."},
                    {"key": "sen_spr_3", "question": "Describe the senator's role in developing recruitment strategies for struggling chapters or organizations.", "expected": "Explain assistance provided to chapters with membership challenges, including strategic planning, training, and direct support for recruitment efforts."}
                ]
            },
            {
                "title": "Member Integration and Development",
                "weight": 10,
                "questions": [
                    {"key": "sen_int_1", "question": "How did the senator ensure that recruited members became active, engaged participants in JCI?", "expected": "Describe follow-up activities, mentoring provided to new members, and integration programs implemented to ensure recruited members became valuable contributors."},
                    {"key": "sen_int_2", "question": "What role did the senator play in developing recruited members into future leaders?", "expected": "Provide examples of recruited members who advanced to leadership positions, detailing the senator's role in their development and progression."}
                ]
            },
            {
                "title": "Recruitment Impact and Sustainability",
                "weight": 10,
                "questions": [
                    {"key": "sen_sus_1", "question": "What long-term impact did the senator's recruitment efforts have on organizational growth and strength?", "expected": "Analyze the sustained impact of recruitment efforts, including organizational growth metrics, enhanced capabilities, and improved chapter performance resulting from new members."},
                    {"key": "sen_sus_2", "question": "How did the senator's recruitment efforts contribute to the overall health and vitality of the JCI movement?", "expected": "Describe broader organizational benefits from recruitment activities, including improved diversity, enhanced skills base, and strengthened community presence."}
                ]
            }
        ]
    }
]

def seed_all_awards():
    Base.metadata.create_all(
        bind=engine,
        tables=[ProjectReportTemplate.__table__, ProjectReportSubmission.__table__]
    )

    with engine.begin() as conn:
        conn.execute(text("DELETE FROM project_report_templates"))
        conn.execute(
            text("""
                INSERT INTO project_report_templates
                (title, description, deadline, award_categories_json, form_schema_json, is_active)
                VALUES (:title, :desc, :deadline, :awards, :schema, 1)
            """),
            {
                "title": "JCI Indonesia Project Report, BoB & Senator Awards Portal",
                "desc": "Formulir pelaporan proyek Chapter & pengajuan resmi JCI Indonesia National Convention Awards (Program Awards, Best of the Best, dan Senator Awards).",
                "deadline": "2026-12-15",
                "awards": json.dumps(AWARD_CATEGORIES_ALL),
                "schema": json.dumps(COMMON_OPENING_FIELDS)
            }
        )
    print(f"Berhasil menanamkan total {len(AWARD_CATEGORIES_ALL)} Kategori Resmi JCI Awards ke MySQL!")

if __name__ == "__main__":
    seed_all_awards()
