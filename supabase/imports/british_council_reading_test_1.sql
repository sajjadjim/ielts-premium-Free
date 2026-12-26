-- =============================================================================
-- ADMIN-PROVIDED READING TEST 1: DOGME 95, SAXOPHONE & SPACE CLEAN-UP
-- =============================================================================
-- Run AFTER supabase/ALL_IN_ONE_MIGRATIONS.sql in Supabase SQL Editor.
-- Creates:
--   - 1 reading_tests row (3 passages, 40 questions, status='draft')
--   - 3 reading_passages rows (100% verbatim text)
--   - 24 reading_paragraphs rows (Passage 1: 10, Passage 2: A-G, Passage 3: A-G)
--   - 9 reading_question_groups rows (shared options, instructions, word limits)
--   - 40 reading_questions rows (0 fabricated answer keys)
--
-- To publish as Practice-Only immediately after running, uncomment the UPDATE
-- at the bottom of this file (or add answer keys first in /admin/reading).
-- =============================================================================

DO $$
DECLARE
  v_test_id UUID;
  v_p1_id UUID;
  v_p2_id UUID;
  v_p3_id UUID;
  v_g_id UUID;
  v_para_text TEXT;
  v_para_idx INTEGER := 0;
  v_p1_full TEXT;
  v_p2_full TEXT;
  v_p3_full TEXT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.reading_tests
    WHERE title = 'IELTS Reading Practice Test - Dogme 95, Saxophone and Space Clean-up'
  ) THEN
    RAISE NOTICE 'Test already exists; skipping duplicate import.';
    RETURN;
  END IF;

  INSERT INTO public.reading_tests (
    title, description, difficulty, test_type, duration_minutes,
    total_passages, total_questions, status, is_published, answer_key_verified, practice_only
  ) VALUES (
    'IELTS Reading Practice Test - Dogme 95, Saxophone and Space Clean-up',
    'Complete 3-passage Academic Reading test (40 questions): Dogme 95, The Story of the Saxophone, and Space Clean-up.',
    'intermediate', 'academic', 60,
    3, 40, 'draft', FALSE, FALSE, FALSE
  ) RETURNING id INTO v_test_id;

  -- ================= PASSAGE 1: DOGME 95 =================
  v_p1_full := $passage1$Since its inception in the 1890s, cinema has seen many technical changes and advances and, as with any art form, there have been many different movements and styles associated with it. In 1995, a collective of Danish film directors wished to change the direction of filmmaking and reinforce the importance of cinematic truth. At the time, Hollywood blockbusters dominated the market. The ‘Dogme 95’ movement was created in order to prove that a big budget did not necessarily equate with quality in filmmaking.

The avant-garde movement was started by directors Lars Von Trier, later known for Melancholia (2011) and Thomas Vinterberg, director of the 2015 film Far from the Madding Crowd. The two directors created a manifesto which outlined certain rules for filmmakers, with the aim of directorial and editorial simplification. These ten rules of filmmaking were later jokingly dubbed the ‘vow of chastity’ by the directors.

The first rule stated that all shooting must be done on location. Furthermore, no props and sets could be brought in. If a specific prop, such as a piano, was needed in the plot, a location which already contained the said prop had to be selected.

The second rule of the manifesto concerned music and sound, asserting that these should be recorded while the film was being shot. If the directors wished to have music in a particular scene, then it had to originate from the characters, such as someone singing or playing a musical instrument on screen. Sound of this type is classified as diegetic; other forms of sound, such as voiceovers, narrations or atmospheric music, are non-diegetic and were therefore not in accordance with the manifesto.

The third rule stated that all filming should be done with a hand-held camera. Usually in filmmaking, cameras are placed on cranes or jibs in order to create a less shaky image and capture all angles. The fourth and fifth rules permitted only the use of colour film and natural lighting in Dogme films. Special lighting and filters were not allowed. The vow of chastity stated explicitly that should there be an unsatisfactory amount of light, a single lamp might be attached to the camera.

The sixth, seventh and eighth rules related to the plot. The film had to be set in the here and now, and in the place in which the filming occurred. Genre movies were unacceptable, so the film could not be horror or fantasy, for example, and had to be realistic. Finally, the films were not allowed to contain superficial action such as murders. These rules meant that the films were concerned with everyday aspects of life such as familial relationships, friendships and so on.

The ninth rule dictated only the use of the Academy 35mm format, the film gauge which is most commonly used in movies. The final rule stated that the director must not be credited. This most likely stemmed from the prevalence of high-budget films at the time, in which the popularity of the directors and actors alike was considered an important factor in choosing to go and see a film. The other aim of the final rule was to stop directors from showcasing their own personal tastes within their films and encouraging them to simply exhibit the truth about the characters and the story.

With these rules in mind, the two directors each went on to make a film following the rules of the manifesto. The first film to be made in accordance to the vow of chastity was Vinterberg’s Festen (1998). The film tells the story of a family gathering celebrating the head of the family’s sixtieth birthday. Vinterberg shot the film on a digital video camera and proceeded to blow it up to fit the 35mm gauge, giving the film a very grainy effect. Furthermore, Vinterberg confessed to having covered a window during a scene in Festen. Thus two of the rules were broken in this film. Every other aspect of the film followed the rules, however, including the sound which was solely diegetic. The film went on to win many awards, including the Jury Prize in the 1998 Cannes Film Festival.

The second Dogme 95 film made was Lars Von Trier’s The Idiots (1998). It portrays a group of adults who are seeking a way to display their ‘inner idiots’. Although he generally complied with the rules, Von Trier admitted to having interfered with the location by moving candles around to achieve the desired lighting. He has been chided for his use of non-diegetic music during a scene of the film, an accusation which Von Trier has rebutted, explaining that he used a harmonica player for the music, and although the player was not in the scene itself, the sound was recorded at the same time as the image.

Following the creation of Festen and Idiots, further Danish directors joined the movement, forming the so-called ‘Dogme Brethren’. Filmmakers from all over the world have since attempted to follow the vow of chastity while creating Dogme 95 films, many finding it an effective way to approach making low-budget films. By 2005, over thirty Dogme 95 films had been made worldwide. Its founders terminated the movement in that year as they felt the manifesto was resulting in formulaic films. Despite this, the influence and importance of Dogme 95 in film history remains undeniable.$passage1$;
  INSERT INTO public.reading_passages (test_id, passage_number, passage_order, title, content, content_format)
  VALUES (v_test_id, 1, 1, 'DOGME 95', v_p1_full, 'plain')
  RETURNING id INTO v_p1_id;

  v_para_idx := 0;
  FOREACH v_para_text IN ARRAY regexp_split_to_array(v_p1_full, E'\n\s*\n') LOOP
    IF length(trim(v_para_text)) > 0 THEN
      v_para_idx := v_para_idx + 1;
      INSERT INTO public.reading_paragraphs (passage_id, paragraph_label, paragraph_order, content)
      VALUES (v_p1_id, NULL, v_para_idx, trim(v_para_text));
    END IF;
  END LOOP;

  -- Group 1: Q1-5 TFNG
  INSERT INTO public.reading_question_groups (test_id, passage_id, group_start, group_end, question_type, instructions, required_answers, shared_options, group_order)
  VALUES (v_test_id, v_p1_id, 1, 5, 'true_false_not_given',
    'Choose TRUE if the statement agrees with the information given in the text, choose FALSE if the statement contradicts the information, or choose NOT GIVEN if there is no information on this.',
    1, '[{"key":"TRUE","text":"TRUE"},{"key":"FALSE","text":"FALSE"},{"key":"NOT GIVEN","text":"NOT GIVEN"}]'::jsonb, 1)
  RETURNING id INTO v_g_id;

  INSERT INTO public.reading_questions (test_id, passage_id, group_id, question_type, question_group_instructions, question_number, question_order, question_text, options) VALUES
  (v_test_id, v_p1_id, v_g_id, 'true_false_not_given', 'Questions 1 - 5: Choose TRUE if the statement agrees with the information given in the text, choose FALSE if the statement contradicts the information, or choose NOT GIVEN if there is no information on this.', 1, 1, 'Dogme 95 aimed to show that good films could be made without spending large sums of money.', '{"choices":[{"key":"TRUE","text":"TRUE"},{"key":"FALSE","text":"FALSE"},{"key":"NOT GIVEN","text":"NOT GIVEN"}]}'::jsonb),
  (v_test_id, v_p1_id, v_g_id, 'true_false_not_given', NULL, 2, 2, 'The Dogme 95 manifesto was launched in 1995, and ran until 2005.', '{"choices":[{"key":"TRUE","text":"TRUE"},{"key":"FALSE","text":"FALSE"},{"key":"NOT GIVEN","text":"NOT GIVEN"}]}'::jsonb),
  (v_test_id, v_p1_id, v_g_id, 'true_false_not_given', NULL, 3, 3, 'The films Melancholia and Far From the Madding Crowd were made in accordance with the principles of the Dogme 95 manifesto.', '{"choices":[{"key":"TRUE","text":"TRUE"},{"key":"FALSE","text":"FALSE"},{"key":"NOT GIVEN","text":"NOT GIVEN"}]}'::jsonb),
  (v_test_id, v_p1_id, v_g_id, 'true_false_not_given', NULL, 4, 4, 'None of the Dogme 95 films ever received critical acclaim.', '{"choices":[{"key":"TRUE","text":"TRUE"},{"key":"FALSE","text":"FALSE"},{"key":"NOT GIVEN","text":"NOT GIVEN"}]}'::jsonb),
  (v_test_id, v_p1_id, v_g_id, 'true_false_not_given', NULL, 5, 5, 'The founders of the movement eventually became disenchanted with it.', '{"choices":[{"key":"TRUE","text":"TRUE"},{"key":"FALSE","text":"FALSE"},{"key":"NOT GIVEN","text":"NOT GIVEN"}]}'::jsonb);

  -- Group 2: Q6-11 Note Completion
  INSERT INTO public.reading_question_groups (test_id, passage_id, group_start, group_end, question_type, instructions, answer_limit, required_answers, group_order)
  VALUES (v_test_id, v_p1_id, 6, 11, 'note_completion', 'Complete the notes below. Write ONE WORD ONLY from the passage for each answer. (The vow of chastity)', 'ONE WORD ONLY', 1, 2)
  RETURNING id INTO v_g_id;

  INSERT INTO public.reading_questions (test_id, passage_id, group_id, question_type, question_group_instructions, question_number, question_order, question_text, options) VALUES
  (v_test_id, v_p1_id, v_g_id, 'note_completion', 'Questions 6 - 11: Complete the notes below. Write ONE WORD ONLY from the passage for each answer. (The vow of chastity)', 6, 6, 'All shooting on location, and no additional objects could be introduced; if the story required an item like a (6) __________, the site chosen had to already include it', '{"word_limit":"ONE WORD ONLY"}'::jsonb),
  (v_test_id, v_p1_id, v_g_id, 'note_completion', NULL, 7, 7, 'Sound recorded while filming; any music had to come from the (7) __________ in the scene', '{"word_limit":"ONE WORD ONLY"}'::jsonb),
  (v_test_id, v_p1_id, v_g_id, 'note_completion', NULL, 8, 8, 'Every shot taken with a (8) __________ camera', '{"word_limit":"ONE WORD ONLY"}'::jsonb),
  (v_test_id, v_p1_id, v_g_id, 'note_completion', NULL, 9, 9, 'Colour film and natural light only — though a (9) __________ could be fixed to the camera if light was too poor', '{"word_limit":"ONE WORD ONLY"}'::jsonb),
  (v_test_id, v_p1_id, v_g_id, 'note_completion', NULL, 10, 10, 'No (10) __________ movies: no horror or fantasy, and no superficial action', '{"word_limit":"ONE WORD ONLY"}'::jsonb),
  (v_test_id, v_p1_id, v_g_id, 'note_completion', NULL, 11, 11, 'The (11) __________ was to receive no credit', '{"word_limit":"ONE WORD ONLY"}'::jsonb);

  -- Group 3: Q12-13 Multiple Choice (Multiple Answers: TWO letters A-E)
  INSERT INTO public.reading_question_groups (test_id, passage_id, group_start, group_end, question_type, instructions, required_answers, shared_options, group_order)
  VALUES (v_test_id, v_p1_id, 12, 13, 'multiple_choice_multiple', 'Choose TWO letters, A - E. Which TWO of the vow''s rules were broken in the making of Festen?', 2,
    '[{"key":"A","text":"Rule one"},{"key":"B","text":"Rule two"},{"key":"C","text":"Rule three"},{"key":"D","text":"Rule four or five"},{"key":"E","text":"Rule nine"}]'::jsonb, 3)
  RETURNING id INTO v_g_id;

  INSERT INTO public.reading_questions (test_id, passage_id, group_id, question_type, question_group_instructions, question_number, question_order, question_text, options) VALUES
  (v_test_id, v_p1_id, v_g_id, 'multiple_choice_multiple', 'Questions 12 - 13: Choose TWO letters, A - E. Which TWO of the vow''s rules were broken in the making of Festen?', 12, 12, 'Which TWO of the vow''s rules were broken in the making of Festen? (Answer 1 of 2)', '{"required_answers":2,"choices":[{"key":"A","text":"Rule one"},{"key":"B","text":"Rule two"},{"key":"C","text":"Rule three"},{"key":"D","text":"Rule four or five"},{"key":"E","text":"Rule nine"}]}'::jsonb),
  (v_test_id, v_p1_id, v_g_id, 'multiple_choice_multiple', NULL, 13, 13, 'Which TWO of the vow''s rules were broken in the making of Festen? (Answer 2 of 2)', '{"required_answers":2,"choices":[{"key":"A","text":"Rule one"},{"key":"B","text":"Rule two"},{"key":"C","text":"Rule three"},{"key":"D","text":"Rule four or five"},{"key":"E","text":"Rule nine"}]}'::jsonb);

  -- ================= PASSAGE 2: THE STORY OF THE SAXOPHONE =================
  v_p2_full := $passage2$A
With its faded gold exterior, looped bell and distinctive soulful sound, the saxophone is one of the most instantly recognisable instruments. Although now most famous for its key role in the development of jazz music, it would be a mistake to believe it has always been this way. Its story is quite unlike that of the equally prominent jazz trio - trombone, clarinet and trumpet - which first appeared in the French military band of the late Middle Ages. In fact it was not until the early 19th Century that the saxophone first appeared on the world stage, thanks to a young Belgian of profound musical ability who had inherited his father's gift for instrument invention.

B
Born in Wallonia in 1814, Adolphe Sax grew up in an environment which struck a perfect harmony of invention and musicality. His father was a keen designer of instruments, and one he made particular design improvements to was the horn. Adolphe had already created several flutes and clarinets from scratch before heading to the Royal Conservatory of Brussels to study woodwind. Following his studies, Sax emerged as a clarinet virtuoso but - much to his master's disappointment - followed in his father's footsteps and proceeded to focus on the improvement of the clarinet. In 1842, he opened a workshop in Paris - then the artistic capital of Europe - where he set about designing instruments.

C
Sax’s opportunity came in 1859 when official changes were made to concert pitch, meaning it would be necessary for every band and orchestra to acquire new woodwind instruments. Originally, Sax invented two families of saxophone, one for orchestral use, the other for military use. The latter gained more exposure in the musical world following Sax's triumph at a head-to-head competition with the existing French military orchestra as part of a project to revolutionise French military music, at the time considered to be an embarrassment to patriotism and prestige. Subsequently, the saxophone made its journey beyond France's borders, through the military bands of much of the Western world.

D
In North America, the instrument became a key component of the popular wind bands where clarinetists also frequently experimented with the saxophone. One such dual instrumentalist, Edouard Lefebre, had fallen in love with the instrument whilst visiting Paris and pledged to make it his life’s work to promote the instrument. He settled in the United States where he eventually joined the John Philip Sousa Band, which toured throughout the United States playing its patriotic military marches and providing a platform for some of the saxophone's early icons. The instrument's popularity soon soared, allowing saxophonists to achieve unprecedented acclaim and riches. However, the fact that many early saxophonists incorporated novel gimmicks - such as simulated animal sounds and wild comic vibratos - within their 'uncultured' performances meant that its potential was yet to be recognised in more high-brow musical circles.

E
While the saxophone continued to gain approval from the public due to its continued use in music hall and vaudeville shows, early jazz pioneers continued to experiment with more traditional members of the horn and woodwind sections - the clarinet, trumpet, and trombone. In addition to the saxophone's negative associations as a frivolous instrument, another concern at the time was that the sound - smooth and mellow - could not compete with blaring trumpets, noisy drums and loud conversation that accompanied jazz performances. To counter this, the mouthpiece was shortened in order to slightly increase amplitude, making the instrument a suitable mouthpiece for the jazz sound. Through former clarinetists - including Sidney Bechet - who did not like the fact that the clarinet was unable to compete in volume with the brass melody instruments, the soprano saxophone became the first variety of the instrument to make a name for itself within the 1920s New Orleans jazz scene.

F
The saxophone became increasingly important in Swing music in the 1930s, which featured baritone saxophone and brass sections of the band playing call-response patterns between each other. Hugely influential towards the end of the 1930s was the work of Coleman Hawkins; it was thanks to him and his playing that the saxophone grew to be an equal of the trumpet within the jazz sound. This momentum grew exponentially through the 1940s Bop and 1950s Bebop periods, which employed the saxophone expertly for solos and improvisations. Charlie Parker - now considered one of jazz's most important pioneers and talented virtuosos - was one of the key exponents of this new style of saxophone-focused jazz.

G
The saxophone has continued to play a prominent role in the development of a variety of types of music up to the present day. Saxophonists such as John Coltrane and Ornette Coleman made full use of the instrument's creative potential through the avant-garde jazz movements of the 1960s and 1970s, experimenting with tonal exploration, harmonics and multiphonics, and Pharaoh Sanders extended its reach to mimic non-Western ethnic sounds. In addition to the occasional flirtations classical music made with the saxophone in the early 20th Century, the instrument has also featured prominently in modern minimalist music as well as film soundtracks. Pop music has had a love affair with the saxophone from the 1950s doo-wop and rock and roll tracks, through to Motown and progressive rock, and platinum sales of albums by saxophone soloists such as Kenny G suggest that our fascination with the instrument remains in full swing.$passage2$;
  INSERT INTO public.reading_passages (test_id, passage_number, passage_order, title, content, content_format)
  VALUES (v_test_id, 2, 2, 'THE STORY OF THE SAXOPHONE', v_p2_full, 'plain')
  RETURNING id INTO v_p2_id;

  v_para_idx := 0;
  FOREACH v_para_text IN ARRAY regexp_split_to_array(v_p2_full, E'\n\s*\n') LOOP
    IF length(trim(v_para_text)) > 0 THEN
      v_para_idx := v_para_idx + 1;
      INSERT INTO public.reading_paragraphs (passage_id, paragraph_label, paragraph_order, content)
      VALUES (v_p2_id, split_part(trim(v_para_text), E'\n', 1), v_para_idx, trim(substring(trim(v_para_text) from 2)));
    END IF;
  END LOOP;

  -- Group 4: Q14-19 Matching Headings
  INSERT INTO public.reading_question_groups (test_id, passage_id, group_start, group_end, question_type, instructions, required_answers, shared_options, group_order)
  VALUES (v_test_id, v_p2_id, 14, 19, 'matching_headings', 'The text has seven paragraphs, A - G. Choose the correct heading for each paragraph.', 1,
    '[{"key":"i","text":"The saxophone''s popularity falls"},{"key":"ii","text":"The saxophone takes centre stage"},{"key":"iii","text":"Success abroad"},{"key":"iv","text":"Late to the show"},{"key":"v","text":"A difficult decision"},{"key":"vi","text":"Two versions - the saxophone''s early success"},{"key":"vii","text":"A child of science and sound"},{"key":"viii","text":"Problems fitting in and how they were solved"},{"key":"ix","text":"New sounds and new audiences"},{"key":"x","text":"The inventor''s riches"}]'::jsonb, 4)
  RETURNING id INTO v_g_id;

  INSERT INTO public.reading_questions (test_id, passage_id, group_id, question_type, question_group_instructions, question_number, question_order, question_text, options) VALUES
  (v_test_id, v_p2_id, v_g_id, 'matching_headings', 'Questions 14 - 19: The text has seven paragraphs, A - G. Choose the correct heading for each paragraph.', 14, 14, 'Paragraph B', '{"choices":[{"key":"i","text":"The saxophone''s popularity falls"},{"key":"ii","text":"The saxophone takes centre stage"},{"key":"iii","text":"Success abroad"},{"key":"iv","text":"Late to the show"},{"key":"v","text":"A difficult decision"},{"key":"vi","text":"Two versions - the saxophone''s early success"},{"key":"vii","text":"A child of science and sound"},{"key":"viii","text":"Problems fitting in and how they were solved"},{"key":"ix","text":"New sounds and new audiences"},{"key":"x","text":"The inventor''s riches"}]}'::jsonb),
  (v_test_id, v_p2_id, v_g_id, 'matching_headings', NULL, 15, 15, 'Paragraph C', '{"choices":[{"key":"i","text":"The saxophone''s popularity falls"},{"key":"ii","text":"The saxophone takes centre stage"},{"key":"iii","text":"Success abroad"},{"key":"iv","text":"Late to the show"},{"key":"v","text":"A difficult decision"},{"key":"vi","text":"Two versions - the saxophone''s early success"},{"key":"vii","text":"A child of science and sound"},{"key":"viii","text":"Problems fitting in and how they were solved"},{"key":"ix","text":"New sounds and new audiences"},{"key":"x","text":"The inventor''s riches"}]}'::jsonb),
  (v_test_id, v_p2_id, v_g_id, 'matching_headings', NULL, 16, 16, 'Paragraph D', '{"choices":[{"key":"i","text":"The saxophone''s popularity falls"},{"key":"ii","text":"The saxophone takes centre stage"},{"key":"iii","text":"Success abroad"},{"key":"iv","text":"Late to the show"},{"key":"v","text":"A difficult decision"},{"key":"vi","text":"Two versions - the saxophone''s early success"},{"key":"vii","text":"A child of science and sound"},{"key":"viii","text":"Problems fitting in and how they were solved"},{"key":"ix","text":"New sounds and new audiences"},{"key":"x","text":"The inventor''s riches"}]}'::jsonb),
  (v_test_id, v_p2_id, v_g_id, 'matching_headings', NULL, 17, 17, 'Paragraph E', '{"choices":[{"key":"i","text":"The saxophone''s popularity falls"},{"key":"ii","text":"The saxophone takes centre stage"},{"key":"iii","text":"Success abroad"},{"key":"iv","text":"Late to the show"},{"key":"v","text":"A difficult decision"},{"key":"vi","text":"Two versions - the saxophone''s early success"},{"key":"vii","text":"A child of science and sound"},{"key":"viii","text":"Problems fitting in and how they were solved"},{"key":"ix","text":"New sounds and new audiences"},{"key":"x","text":"The inventor''s riches"}]}'::jsonb),
  (v_test_id, v_p2_id, v_g_id, 'matching_headings', NULL, 18, 18, 'Paragraph F', '{"choices":[{"key":"i","text":"The saxophone''s popularity falls"},{"key":"ii","text":"The saxophone takes centre stage"},{"key":"iii","text":"Success abroad"},{"key":"iv","text":"Late to the show"},{"key":"v","text":"A difficult decision"},{"key":"vi","text":"Two versions - the saxophone''s early success"},{"key":"vii","text":"A child of science and sound"},{"key":"viii","text":"Problems fitting in and how they were solved"},{"key":"ix","text":"New sounds and new audiences"},{"key":"x","text":"The inventor''s riches"}]}'::jsonb),
  (v_test_id, v_p2_id, v_g_id, 'matching_headings', NULL, 19, 19, 'Paragraph G', '{"choices":[{"key":"i","text":"The saxophone''s popularity falls"},{"key":"ii","text":"The saxophone takes centre stage"},{"key":"iii","text":"Success abroad"},{"key":"iv","text":"Late to the show"},{"key":"v","text":"A difficult decision"},{"key":"vi","text":"Two versions - the saxophone''s early success"},{"key":"vii","text":"A child of science and sound"},{"key":"viii","text":"Problems fitting in and how they were solved"},{"key":"ix","text":"New sounds and new audiences"},{"key":"x","text":"The inventor''s riches"}]}'::jsonb);

  -- Group 5: Q20-22 Sentence Completion
  INSERT INTO public.reading_question_groups (test_id, passage_id, group_start, group_end, question_type, instructions, answer_limit, required_answers, group_order)
  VALUES (v_test_id, v_p2_id, 20, 22, 'sentence_completion', 'Complete the sentences below. Write NO MORE THAN TWO WORDS from the passage for each answer.', 'NO MORE THAN TWO WORDS', 1, 5)
  RETURNING id INTO v_g_id;

  INSERT INTO public.reading_questions (test_id, passage_id, group_id, question_type, question_group_instructions, question_number, question_order, question_text, options) VALUES
  (v_test_id, v_p2_id, v_g_id, 'sentence_completion', 'Questions 20 - 22: Complete the sentences below. Write NO MORE THAN TWO WORDS from the passage for each answer.', 20, 20, 'The saxophone''s inventor was a __________ from a musical family.', '{"word_limit":"NO MORE THAN TWO WORDS"}'::jsonb),
  (v_test_id, v_p2_id, v_g_id, 'sentence_completion', NULL, 21, 21, 'Sax''s father also developed musical instruments, including the __________.', '{"word_limit":"NO MORE THAN TWO WORDS"}'::jsonb),
  (v_test_id, v_p2_id, v_g_id, 'sentence_completion', NULL, 22, 22, 'Like the trumpet, trombone and clarinet, the saxophone also owes much of its early success to its use in __________ music.', '{"word_limit":"NO MORE THAN TWO WORDS"}'::jsonb);

  -- Group 6: Q23-26 Matching Features
  INSERT INTO public.reading_question_groups (test_id, passage_id, group_start, group_end, question_type, instructions, required_answers, shared_options, group_order)
  VALUES (v_test_id, v_p2_id, 23, 26, 'matching_features', 'Choose the correct person for each question.', 1,
    '[{"key":"A","text":"Coleman Hawkins"},{"key":"B","text":"Charlie Parker"},{"key":"C","text":"Edouard Lefebre"},{"key":"D","text":"Kenny G"},{"key":"E","text":"Ornette Coleman"},{"key":"F","text":"Sidney Bechet"}]'::jsonb, 6)
  RETURNING id INTO v_g_id;

  INSERT INTO public.reading_questions (test_id, passage_id, group_id, question_type, question_group_instructions, question_number, question_order, question_text, options) VALUES
  (v_test_id, v_p2_id, v_g_id, 'matching_features', 'Questions 23 - 26: Choose the correct person for each question.', 23, 23, 'Which musician introduced the instrument to new places and new people?', '{"choices":[{"key":"A","text":"Coleman Hawkins"},{"key":"B","text":"Charlie Parker"},{"key":"C","text":"Edouard Lefebre"},{"key":"D","text":"Kenny G"},{"key":"E","text":"Ornette Coleman"},{"key":"F","text":"Sidney Bechet"}]}'::jsonb),
  (v_test_id, v_p2_id, v_g_id, 'matching_features', NULL, 24, 24, 'Which musician chose to play the saxophone over another instrument because he thought it was more suited to his style of music?', '{"choices":[{"key":"A","text":"Coleman Hawkins"},{"key":"B","text":"Charlie Parker"},{"key":"C","text":"Edouard Lefebre"},{"key":"D","text":"Kenny G"},{"key":"E","text":"Ornette Coleman"},{"key":"F","text":"Sidney Bechet"}]}'::jsonb),
  (v_test_id, v_p2_id, v_g_id, 'matching_features', NULL, 25, 25, 'Which musician was responsible for making the saxophone as important to jazz as one other instrument was?', '{"choices":[{"key":"A","text":"Coleman Hawkins"},{"key":"B","text":"Charlie Parker"},{"key":"C","text":"Edouard Lefebre"},{"key":"D","text":"Kenny G"},{"key":"E","text":"Ornette Coleman"},{"key":"F","text":"Sidney Bechet"}]}'::jsonb),
  (v_test_id, v_p2_id, v_g_id, 'matching_features', NULL, 26, 26, 'Which musician was a leading figure in a new style built on saxophone solos and improvisations?', '{"choices":[{"key":"A","text":"Coleman Hawkins"},{"key":"B","text":"Charlie Parker"},{"key":"C","text":"Edouard Lefebre"},{"key":"D","text":"Kenny G"},{"key":"E","text":"Ornette Coleman"},{"key":"F","text":"Sidney Bechet"}]}'::jsonb);

  -- ================= PASSAGE 3: SPACE CLEAN-UP =================
  v_p3_full := $passage3$A
When the Soviet Union successfully launched Sputnik 1 in 1957, it was the first artificial satellite ever to enter orbit around the Earth, and the project's success marked a significant milestone in the history of the exploration of space. There was suddenly a profound change in human perspective, a change which would, in subsequent years, become ever more marked as scientists progressively acquired the ability to study aspects of the planet from a new (and not Earth-bound) point of view. However, the technology employed on that first satellite mission was astoundingly simple when compared to what would follow. To cite just one example of this, Sputnik 1 only employed four very basic radio transmitters. Commercial satellites in 2017 routinely employ dozens of extremely complex ‘transponders’.

B
Increasing use of ever-more sophisticated satellites has now permeated almost all aspects of modern life. Telecommunications could not function without them, and neither could the precision geo-location and navigational aids which we all take for granted. Worldwide monitoring of weather patterns has produced not only better forecasting, but an awareness of the human impact on the planet. Satellite imaging of the Earth is essential in conflict resolution and disaster management. Other satellites, such as the Hubble Space Telescope, are being used to collect data which help us understand the universe beyond our planet. Indeed, the International Space Station, on which a constantly changing crew of astronauts live, is another type of satellite.

C
Whilst the use of satellite technology has had a far-reaching impact on our lives, the question remains of what happens to these machines when they are no longer functional. In total over 6,600 satellites have been launched since Sputnik 1. Of the estimated 3,600 which are still in Earth’s orbit, only 1,000 remain in operation with the rest having become lifeless space debris. The problem of space debris is also self-perpetuating; when two satellites collide, many more pieces of rubbish are produced. A recent collision between two relatively small satellites created over 2,000 trackable pieces. There are now tens of thousands of objects larger than 5cm in diameter in orbit and an estimated one hundred million man-made pieces larger than 1mm. This ever-growing volume of junk is referred to as the Kessler syndrome, whereby each collision creates ever more debris, increasing chances of further collisions.

D
This growing volume of space waste can have serious consequences. Debris hurtling through space can strike working satellites, rendering them inoperable. Not only is this incredibly costly, but it can also take entire communications or tracking networks offline. The danger increases with the involvement of manned spacecraft. In 2007, a piece of space debris pierced the radiator of US space shuttle Endeavour. The International Space Station has also faced problems. Despite being in an orbit with relatively little space debris, it is frequently forced to make time-consuming manoeuvres out of the path of fragments of rubbish. As a result, it is essential that pieces of space debris are constantly tracked. When they do not have the necessary three days’ warning to change the craft’s path, the crew members are increasingly told to take shelter in Soyuz, the evacuation craft.

E
With more satellites and spacecraft being launched every year, the problem of space debris needs a solution, one of which has recently been trialled by the Japanese. At the end of 2016, Kyoritsu was taken into orbit and released. Kyoritsu is a type of satellite from which a kilometre-long cable manufactured by a fishing net company is tethered to a 20-kilogram mass. As this moves through the Earth’s magnetic field, it generates an electric current which slows down space debris it comes into contact with. When travelling at a slower speed the debris is forced down into the Earth’s atmosphere where it burns up and is destroyed upon falling to Earth. Although the initial trial of Kyoritsu was unsuccessful as the tether failed to deploy, the team are hopeful for its future use.

F
A further solution may come in redesigning both the types of satellites we use and the technology to retrieve them. As technology has improved, we have the opportunity to create much more compact satellites with considerably lower deployment costs. Many scientists worry that this will lead to a proliferation of debris as these smaller devices fall out of service. However, when Switzerland recently launched their first satellites, which were no larger than a briefcase, they understood the need to have a system in place to avoid them ending their life cycle as space debris. It is for this reason that they designed CleanSpace 1, a satellite with a cone-shaped net at the front which can unfold and then entrap smaller satellites. Once its targets have been captured, it can then slow down and de-orbit, burning everything up as it re-enters the atmosphere. CleanSpace 1 is scheduled to launch in 2018 to recapture the Swiss satellites.

G
Brian Weeden, a technical advisor for the Secure World Foundation, has suggested that space debris was a ‘super wicked problem’. Super wicked problems are complex issues without any clear solution, and little time to find one. This is not helped by the fact that no central organisation takes responsibility. However, there are signs that more people are taking this issue seriously with both commercial and national space organisations understanding the need for sustainability in satellite deployment. Technologies like Kyoritsu and CleanSpace 1 are being developed but more programmes are needed. At present, Kessler syndrome still poses a real threat and the volume of space debris is growing.$passage3$;
  INSERT INTO public.reading_passages (test_id, passage_number, passage_order, title, content, content_format)
  VALUES (v_test_id, 3, 3, 'SPACE CLEAN-UP', v_p3_full, 'plain')
  RETURNING id INTO v_p3_id;

  v_para_idx := 0;
  FOREACH v_para_text IN ARRAY regexp_split_to_array(v_p3_full, E'\n\s*\n') LOOP
    IF length(trim(v_para_text)) > 0 THEN
      v_para_idx := v_para_idx + 1;
      INSERT INTO public.reading_paragraphs (passage_id, paragraph_label, paragraph_order, content)
      VALUES (v_p3_id, split_part(trim(v_para_text), E'\n', 1), v_para_idx, trim(substring(trim(v_para_text) from 2)));
    END IF;
  END LOOP;

  -- Group 7: Q27-31 Matching Information
  INSERT INTO public.reading_question_groups (test_id, passage_id, group_start, group_end, question_type, instructions, required_answers, shared_options, group_order)
  VALUES (v_test_id, v_p3_id, 27, 31, 'matching_information', 'Look at the paragraphs (A - G). Which paragraph mentions the following? NB You may choose any letter more than once.', 1,
    '[{"key":"A","text":"Paragraph A"},{"key":"B","text":"Paragraph B"},{"key":"C","text":"Paragraph C"},{"key":"D","text":"Paragraph D"},{"key":"E","text":"Paragraph E"},{"key":"F","text":"Paragraph F"},{"key":"G","text":"Paragraph G"}]'::jsonb, 7)
  RETURNING id INTO v_g_id;

  INSERT INTO public.reading_questions (test_id, passage_id, group_id, question_type, question_group_instructions, question_number, question_order, question_text, options) VALUES
  (v_test_id, v_p3_id, v_g_id, 'matching_information', 'Questions 27 - 31: Look at the paragraphs (A - G). Which paragraph mentions the following? NB You may choose any letter more than once.', 27, 27, 'Satellites being smaller and cheaper to launch than they used to be', '{"choices":[{"key":"A","text":"Paragraph A"},{"key":"B","text":"Paragraph B"},{"key":"C","text":"Paragraph C"},{"key":"D","text":"Paragraph D"},{"key":"E","text":"Paragraph E"},{"key":"F","text":"Paragraph F"},{"key":"G","text":"Paragraph G"}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'matching_information', NULL, 28, 28, 'Space junk orbiting more slowly if it comes into contact with electricity', '{"choices":[{"key":"A","text":"Paragraph A"},{"key":"B","text":"Paragraph B"},{"key":"C","text":"Paragraph C"},{"key":"D","text":"Paragraph D"},{"key":"E","text":"Paragraph E"},{"key":"F","text":"Paragraph F"},{"key":"G","text":"Paragraph G"}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'matching_information', NULL, 29, 29, 'Some paths round the Earth containing less debris than others', '{"choices":[{"key":"A","text":"Paragraph A"},{"key":"B","text":"Paragraph B"},{"key":"C","text":"Paragraph C"},{"key":"D","text":"Paragraph D"},{"key":"E","text":"Paragraph E"},{"key":"F","text":"Paragraph F"},{"key":"G","text":"Paragraph G"}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'matching_information', NULL, 30, 30, 'Satellites performing a wide range of functions', '{"choices":[{"key":"A","text":"Paragraph A"},{"key":"B","text":"Paragraph B"},{"key":"C","text":"Paragraph C"},{"key":"D","text":"Paragraph D"},{"key":"E","text":"Paragraph E"},{"key":"F","text":"Paragraph F"},{"key":"G","text":"Paragraph G"}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'matching_information', NULL, 31, 31, 'Astronauts facing delays and dangers as a result of space debris', '{"choices":[{"key":"A","text":"Paragraph A"},{"key":"B","text":"Paragraph B"},{"key":"C","text":"Paragraph C"},{"key":"D","text":"Paragraph D"},{"key":"E","text":"Paragraph E"},{"key":"F","text":"Paragraph F"},{"key":"G","text":"Paragraph G"}]}'::jsonb);

  -- Group 8: Q32-37 Summary Completion
  INSERT INTO public.reading_question_groups (test_id, passage_id, group_start, group_end, question_type, instructions, required_answers, shared_options, group_order)
  VALUES (v_test_id, v_p3_id, 32, 37, 'summary_completion', 'Complete the summary with the words from the list. Write the correct letter A - J for each answer. (Two ways of dealing with space debris)', 1,
    '[{"key":"A","text":"weight"},{"key":"B","text":"orbit"},{"key":"C","text":"volume"},{"key":"D","text":"number"},{"key":"E","text":"cable"},{"key":"F","text":"netting"},{"key":"G","text":"size"},{"key":"H","text":"Swiss"},{"key":"I","text":"Japanese"},{"key":"J","text":"shape"}]'::jsonb, 8)
  RETURNING id INTO v_g_id;

  INSERT INTO public.reading_questions (test_id, passage_id, group_id, question_type, question_group_instructions, question_number, question_order, question_text, options) VALUES
  (v_test_id, v_p3_id, v_g_id, 'summary_completion', 'Questions 32 - 37: Complete the summary with the words from the list. Write the correct letter A - J for each answer. (Two ways of dealing with space debris)', 32, 32, 'Two solutions to the problem of space debris have been developed. These are similar in that they both work by changing the (32) __________ of the debris and making it burn up as it enters Earth''s atmosphere.', '{"choices":[{"key":"A","text":"weight"},{"key":"B","text":"orbit"},{"key":"C","text":"volume"},{"key":"D","text":"number"},{"key":"E","text":"cable"},{"key":"F","text":"netting"},{"key":"G","text":"size"},{"key":"H","text":"Swiss"},{"key":"I","text":"Japanese"},{"key":"J","text":"shape"}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'summary_completion', NULL, 33, 33, '(33) __________ engineers have invented a satellite which uses netting to catch defunct satellites...', '{"choices":[{"key":"A","text":"weight"},{"key":"B","text":"orbit"},{"key":"C","text":"volume"},{"key":"D","text":"number"},{"key":"E","text":"cable"},{"key":"F","text":"netting"},{"key":"G","text":"size"},{"key":"H","text":"Swiss"},{"key":"I","text":"Japanese"},{"key":"J","text":"shape"}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'summary_completion', NULL, 34, 34, '...invented a satellite which uses (34) __________ to catch defunct satellites...', '{"choices":[{"key":"A","text":"weight"},{"key":"B","text":"orbit"},{"key":"C","text":"volume"},{"key":"D","text":"number"},{"key":"E","text":"cable"},{"key":"F","text":"netting"},{"key":"G","text":"size"},{"key":"H","text":"Swiss"},{"key":"I","text":"Japanese"},{"key":"J","text":"shape"}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'summary_completion', NULL, 35, 35, '...although this solution will only work with debris of a certain (35) __________.', '{"choices":[{"key":"A","text":"weight"},{"key":"B","text":"orbit"},{"key":"C","text":"volume"},{"key":"D","text":"number"},{"key":"E","text":"cable"},{"key":"F","text":"netting"},{"key":"G","text":"size"},{"key":"H","text":"Swiss"},{"key":"I","text":"Japanese"},{"key":"J","text":"shape"}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'summary_completion', NULL, 36, 36, 'Meanwhile, by using a kilometre-long cable, (36) __________ engineers have attached a weight to a satellite...', '{"choices":[{"key":"A","text":"weight"},{"key":"B","text":"orbit"},{"key":"C","text":"volume"},{"key":"D","text":"number"},{"key":"E","text":"cable"},{"key":"F","text":"netting"},{"key":"G","text":"size"},{"key":"H","text":"Swiss"},{"key":"I","text":"Japanese"},{"key":"J","text":"shape"}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'summary_completion', NULL, 37, 37, '...engineers have attached a (37) __________ to a satellite, which forces debris to lose speed and fall to Earth.', '{"choices":[{"key":"A","text":"weight"},{"key":"B","text":"orbit"},{"key":"C","text":"volume"},{"key":"D","text":"number"},{"key":"E","text":"cable"},{"key":"F","text":"netting"},{"key":"G","text":"size"},{"key":"H","text":"Swiss"},{"key":"I","text":"Japanese"},{"key":"J","text":"shape"}]}'::jsonb);

  -- Group 9: Q38-40 Multiple Choice (Single Answer)
  INSERT INTO public.reading_question_groups (test_id, passage_id, group_start, group_end, question_type, instructions, required_answers, group_order)
  VALUES (v_test_id, v_p3_id, 38, 40, 'multiple_choice_single', 'Choose the correct answer.', 1, 9)
  RETURNING id INTO v_g_id;

  INSERT INTO public.reading_questions (test_id, passage_id, group_id, question_type, question_group_instructions, question_number, question_order, question_text, options) VALUES
  (v_test_id, v_p3_id, v_g_id, 'multiple_choice_single', 'Questions 38 - 40: Choose the correct answer.', 38, 38, 'What is the primary consequence of the Kessler syndrome as described in the text?', '{"choices":[{"key":"A","text":"The Earth’s magnetic field slows down debris, causing it to burn up."},{"key":"B","text":"Collisions generate more debris, which increases the likelihood of further collisions."},{"key":"C","text":"Space debris is systematically tracked and removed by international agencies."},{"key":"D","text":"Satellites are designed to self-destruct upon reaching the end of their operational life."}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'multiple_choice_single', NULL, 39, 39, 'What was the intended outcome of Kyoritsu’s tether system?', '{"choices":[{"key":"A","text":"To deploy a net to capture debris."},{"key":"B","text":"To slow down debris so it burns up in the Earth’s atmosphere."},{"key":"C","text":"To redirect debris into a higher orbit."},{"key":"D","text":"To track debris more accurately."}]}'::jsonb),
  (v_test_id, v_p3_id, v_g_id, 'multiple_choice_single', NULL, 40, 40, 'What does Brian Weeden’s description of space debris as a "super wicked problem" imply about his view on addressing it?', '{"choices":[{"key":"A","text":"He believes it is a problem that can be solved with existing technology if properly funded."},{"key":"B","text":"He suggests it requires immediate, collective action but that it suffers due to its complexity and lack of clear accountability."},{"key":"C","text":"He argues that it is primarily the responsibility of commercial space companies to resolve."},{"key":"D","text":"He feels it is an issue that will eventually resolve itself as technology advances."}]}'::jsonb);

  RAISE NOTICE 'Imported Test 1 (Dogme 95, Saxophone, Space Clean-up): id=%, 3 passages, 9 groups, 40 questions (status=draft, 0 fabricated answers)', v_test_id;
END $$;

-- Optional: Publish immediately in Practice-Only mode (no auto-scoring until answer keys are added):
-- UPDATE public.reading_tests
-- SET is_published = TRUE, status = 'published', practice_only = TRUE
-- WHERE title = 'IELTS Reading Practice Test - Dogme 95, Saxophone and Space Clean-up';
