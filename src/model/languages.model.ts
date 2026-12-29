import { Pool, PoolClient } from 'pg'
import pool from '../connect'
import { NotFoundError } from '../errors'

export type NewLanguage = {
    name : string
}

export type Language = NewLanguage & {
    id : number
}

type LanguageRow = Language & {
    active : boolean
}


function rowToLanguage(row : LanguageRow) : Language {
    return {
        id : row.id,
        name : row.name
    };
}


class Languages {

    // ======================================================================================================================
    // ==================================================LANGUAGES===========================================================
    // ======================================================================================================================

    /**
    * Creates a new language in the database.
    * @returns Id of the created language.
    */
    async createLanguage(language : NewLanguage) : Promise<number> {
        let response = await pool.query<{id : number}>(`
            INSERT INTO languages (name, active)
            VALUES ($1, true)
            RETURNING id;
        `,
        [language.name]);

        return response.rows[0].id;
    }

    /**
    * Gets language from the database by id
    * @returns The language
    * @throws {NotFoundError} If the language is not found.
    */
    async getLanguage(id : number) : Promise<Language> {
        let response = await pool.query<LanguageRow>(`
            SELECT *
            FROM languages
            WHERE id = $1
            AND active = true;
        `,
        [id]);

        if (!response.rowCount) {
            throw new NotFoundError('Language', id);
        }

        return rowToLanguage(response.rows[0]);
    }

    /**
    * Updates an existing language by id.
    * @throws {NotFoundError} If no language with the specified id exists.
    */
    async editLanguage(language : Language) : Promise<void> {
        let response = await pool.query(`
            UPDATE languages
            SET name = $2
            WHERE id = $1
            AND active = true;
        `,
        [
            language.id,
            language.name
        ]
        );

        if (!response.rowCount) {
            throw new NotFoundError('Language', language.id);
        }
    }

    /**
     * 'Deletes' an existing language (by setting the active column to false)
     * @throws {NotFoundError} If no active language with the specified id exists
     */
    async deleteLanguage(id : number) : Promise<void> {
        let response = await pool.query(`
            UPDATE languages
            SET active = false
            WHERE id = $1
            AND active = true;
        `,
        [id]);

        if (!response.rowCount) {
            throw new NotFoundError('Language', id);
        }
    }

    /**
    * Returns all languages sorted alphabetically
    * @returns array of languages
    */
    async getLanguages() : Promise<Language[]> {
        let response = await pool.query<LanguageRow>(`
            SELECT *
            FROM languages
            WHERE active = true
            ORDER BY name;
        `);

        return response.rows.map(rowToLanguage);
    }

    // ======================================================================================================================
    // ===============================================GUIDE LANGUAGES========================================================
    // ======================================================================================================================

    /**
    * Get all the languages assigned to a guide, sorted alphabetically
    */
    async getGuideLanguages(guideId : number, client : Pool | PoolClient = pool) : Promise<Language[]> {
        let response = await client.query<LanguageRow>(`
            SELECT l.*
            FROM languages l
            JOIN guideLanguage gl ON gl.languageId = l.id
            WHERE gl.userId = $1
            AND l.active = true
            ORDER BY l.name;
        `,
        [guideId]);

        return response.rows.map(rowToLanguage);
    }

    /**
    * Assigns a language to a guide. Does nothing if the guide already has it.
    * @throws {NotFoundError} If no active language with the specified id exists.
    */
    async addLanguageToGuide(guideId : number, languageId : number, client : Pool | PoolClient = pool) : Promise<void> {
        // DO UPDATE (instead of DO NOTHING) makes an existing assignment count as an affected row,
        // so rowCount is 0 only when the language is missing or inactive.
        let response = await client.query(`
            INSERT INTO guideLanguage (userId, languageId)
            SELECT $1::integer, id
            FROM languages
            WHERE id = $2
            AND active = true
            ON CONFLICT (userId, languageId) DO UPDATE
            SET languageId = EXCLUDED.languageId;
        `,
        [guideId, languageId]);

        if (!response.rowCount) {
            throw new NotFoundError('Language', languageId);
        }
    }

    /**
    * Removes a language from a guide.
    * @throws {NotFoundError} If the guide does not have the specified language.
    */
    async removeLanguageFromGuide(guideId : number, languageId : number, client : Pool | PoolClient = pool) : Promise<void> {
        let response = await client.query(`
            DELETE FROM guideLanguage
            WHERE userId = $1
            AND languageId = $2;
        `,
        [guideId, languageId]);

        if (!response.rowCount) {
            throw new NotFoundError('GuideLanguage', languageId);
        }
    }
}

export const languages = new Languages();